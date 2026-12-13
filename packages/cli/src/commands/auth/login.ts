import { Flags } from '@oclif/core';
import { BaseCommand } from '../../base-command.js';
import {
  setProfile,
  setActiveProfile,
  getActiveProfile,
  getProfile,
  getSecretStorage,
  getAuthMethod,
  expiresAtFromNow,
  tokenSource,
  type Profile,
} from '../../profiles.js';
import { isSecretStoreAvailable } from '../../secret-store.js';
import { ApiError, request } from '../../client.js';
import { outputError } from '../../output.js';
import { fetchIdentity, type TokenInfo } from '../../identity.js';
import { revokeSession, type SessionRevocation } from '../../token-refresh.js';
import {
  OAuthError,
  copyToClipboard,
  deviceName,
  pollForToken,
  requestDeviceCode,
  type DeviceCodeGrant,
  type TokenGrant,
} from '../../oauth.js';
import { browserLogin, hasLocalBrowser } from '../../browser-login.js';

export default class AuthLogin extends BaseCommand {
  static override description = 'Вход в аккаунт и сохранение профиля';

  static override examples = [
    '<%= config.bin %> auth login',
    '<%= config.bin %> auth login --profile personal',
    '<%= config.bin %> auth login --device-code',
    'pbpaste | <%= config.bin %> auth login --profile bot-notify --token -',
  ];

  static override flags = {
    ...BaseCommand.baseFlags,
    profile: Flags.string({
      char: 'p',
      description: 'Имя профиля (по умолчанию "default")',
      default: 'default',
    }),
    token: Flags.string({
      description:
        'Войти готовым токеном вместо входа через браузер. Значение `-` читает токен из потока ввода, не оставляя его в истории оболочки',
    }),
    'device-code': Flags.boolean({
      description: 'Войти по коду устройства без запуска браузера',
      default: false,
    }),
    'no-browser': Flags.boolean({
      description: 'Не открывать браузер — только напечатать адрес и код',
      default: false,
    }),
    'insecure-storage': Flags.boolean({
      description: 'Хранить токен в файле конфигурации, а не в хранилище ключей ОС',
      default: false,
    }),
  };

  async run(): Promise<void> {
    const { flags } = await this.parse(AuthLogin);
    this.parsedFlags = flags;

    const profileName = flags.profile ?? 'default';

    // `--token -` reads the value from stdin. A secret passed as an argument
    // lands in the shell history and is visible in the process list to everyone
    // on the machine — and this is the CI path, where the token is long-lived.
    // Reading a terminal instead of a pipe would just hang with no output until
    // the person guesses to press Ctrl-D. Say what was expected instead.
    if (flags.token === '-' && process.stdin.isTTY) {
      outputError(
        {
          error:
            'Option --token - reads the token from stdin. Pipe it in, for example from the clipboard: pbpaste | pachca auth login --token -',
          type: 'PACHCA_USAGE_ERROR',
          code: null,
        },
        this.getOutputFormat(),
      );
      this.exit(2);
    }

    const token = flags.token === '-' ? await readTokenFromStdin() : flags.token;
    if (flags.token === '-' && !token) {
      outputError(
        { error: 'No token on stdin', type: 'PACHCA_USAGE_ERROR', code: null },
        this.getOutputFormat(),
      );
      this.exit(2);
    }
    flags.token = token;

    // Confirmation happens in a browser, so without a person at the terminal
    // there is nobody to confirm. CI and scripts pass a ready token instead.
    if (!flags.token && !this.isInteractive()) {
      outputError(
        {
          error: 'Token required in non-interactive mode. Use --token flag or PACHCA_TOKEN.',
          type: 'PACHCA_USAGE_ERROR',
          code: null,
        },
        this.getOutputFormat(),
      );
      this.exit(2);
    }

    const grant = flags.token
      ? { access_token: flags.token }
      : await this.login(profileName, flags['device-code'] || flags['no-browser'], flags.quiet);

    const tokenInfo = await this.verifyToken(grant.access_token);
    const identity = await fetchIdentity(grant.access_token, tokenInfo.user_id);

    const scopes = grant.scope ? grant.scope.split(' ').filter(Boolean) : tokenInfo.scopes;

    const profile: Profile = {
      type: identity.isBot ? 'bot' : 'user',
      token: grant.access_token,
      user: identity.isBot ? `${identity.name} (бот)` : identity.name,
      email: identity.email,
      ...(flags.token
        ? { auth: 'token' as const }
        : {
            auth: 'oauth' as const,
            refresh_token: grant.refresh_token,
            expires_at: grant.expires_in ? expiresAtFromNow(grant.expires_in) : undefined,
          }),
      ...(scopes?.length ? { scopes } : {}),
      // Probed rather than assumed: on Linux the module loads even with no
      // Secret Service running, and a profile marked `keyring` that cannot be
      // read back would lock the user out of the session they just created.
      storage:
        !flags['insecure-storage'] && isSecretStoreAvailable()
          ? ('keyring' as const)
          : ('file' as const),
    };

    // Only now, with the new login verified, close the one it replaces.
    const previous = await this.closePreviousLogin(profileName, grant.access_token);

    setProfile(profileName, profile);
    if (!getActiveProfile()) setActiveProfile(profileName);

    // setProfile downgrades to the file if the write failed, so report what was
    // actually stored, not what was asked for.
    const saved = getProfile(profileName) ?? profile;
    this.report(profileName, saved, scopes, previous);
  }

  /**
   * Close the browser login a new login to the same profile replaces.
   *
   * Overwriting the profile drops its refresh token, and with it the last way to
   * close that login from here: it would stay open in the «Токены CLI» list under
   * the same device name as the new one. It runs before the profile is written:
   * `revokeSession` may first renew an expired token, and the renewal is saved to
   * the profile it came from. A pasted token is not the CLI's to cancel, so a
   * profile without a browser login is left alone. Any failure here is only a
   * warning: the new login has already succeeded.
   */
  private async closePreviousLogin(
    profileName: string,
    newToken: string,
  ): Promise<SessionRevocation | undefined> {
    const previous = getProfile(profileName);
    if (!previous || getAuthMethod(previous) !== 'oauth') return undefined;
    // The same token pasted back into its own profile: nothing is being replaced.
    if (previous.token && previous.token === newToken) return undefined;
    try {
      return await revokeSession(profileName, previous);
    } catch {
      return 'open';
    }
  }

  private async login(profileName: string, deviceOnly: boolean, quiet?: boolean): Promise<TokenGrant> {
    const device = deviceName(profileName);
    if (!deviceOnly && hasLocalBrowser()) {
      if (!quiet) process.stderr.write('Подтвердите вход в браузере. Для отмены нажмите Ctrl+C.\n');
      try {
        const grant = await browserLogin(device);
        if (grant) return grant;
      } catch (error) {
        this.failOAuth(error, 'Вход не завершён');
      }
    }

    // Always print the address and code separately, even in quiet mode.
    let grant: DeviceCodeGrant;
    try {
      grant = await requestDeviceCode(device);
    } catch (error) {
      this.failOAuth(error, 'Не удалось начать вход');
    }

    const copied = copyToClipboard(grant.user_code);
    process.stderr.write(`\n  Откройте ${grant.verification_uri}\n`);
    process.stderr.write(`  и введите код: ${grant.user_code}\n`);
    if (copied) process.stderr.write(`  (код скопирован в буфер обмена)\n`);
    if (!quiet) process.stderr.write(`\n  Ожидаю подтверждения…\n`);

    try {
      return await pollForToken(grant);
    } catch (error) {
      this.failOAuth(error, 'Вход не завершён');
    }
  }

  private failOAuth(error: unknown, summary: string): never {
    if (!(error instanceof OAuthError)) throw error;

    const explanations: Record<string, string> = {
      access_denied: 'Вход отклонён в браузере',
      expired_token: 'Код истёк — запустите вход заново',
      network_error: 'Не удалось подключиться к серверу',
    };
    const message = explanations[error.code] ?? error.description ?? error.code;

    outputError(
      {
        error: summary,
        code: error.status ?? null,
        type: 'PACHCA_AUTH_LOGIN_ERROR',
        message,
        oauth_error: error.code,
      },
      this.getOutputFormat(),
    );
    this.exit(3);
  }

  private async verifyToken(token: string): Promise<TokenInfo> {
    try {
      const response = await request(
        { method: 'GET', path: '/oauth/token/info', token },
        { quiet: this.parsedFlags.quiet },
      );
      return (response.data as { data: TokenInfo }).data;
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.details.code === 401) {
          const format = this.getOutputFormat();
          if (format === 'json' || !process.stderr.isTTY) {
            outputError(
              {
                error: 'Invalid token',
                code: 401,
                type: 'PACHCA_AUTH_LOGIN_ERROR',
                message: 'Токен недействителен — сохранение отменено',
              },
              format,
            );
          } else {
            process.stderr.write(`✗ Токен недействителен — сохранение отменено.\n\n`);
            process.stderr.write(`  Проверьте токен и попробуйте снова:\n`);
            process.stderr.write(`    pachca auth login --token <ваш токен>\n\n`);
            process.stderr.write(`  Документация: https://dev.pachca.com/api/authorization\n`);
          }
          this.exit(3);
        }
        if (error.details.type === 'PACHCA_NETWORK_ERROR') {
          const format = this.getOutputFormat();
          if (format === 'json' || !process.stderr.isTTY) {
            outputError(
              {
                error: 'Network error',
                code: null,
                type: 'PACHCA_NETWORK_ERROR',
                message: 'Не удалось подключиться к серверу — сохранение отменено',
              },
              format,
            );
          } else {
            process.stderr.write(`✗ Не удалось подключиться к серверу — сохранение отменено.\n\n`);
            process.stderr.write(`  Проверьте подключение к интернету и попробуйте снова:\n`);
            process.stderr.write(`    pachca auth login\n`);
          }
          this.exit(1);
        }
      }
      throw error;
    }
  }

  private report(
    profileName: string,
    profile: Profile,
    scopes?: string[],
    previous?: SessionRevocation,
  ): void {
    const format = this.getOutputFormat();

    if (format === 'json') {
      this.output({
        profile: profileName,
        type: profile.type,
        user: profile.user,
        email: profile.email ?? null,
        auth: profile.auth ?? 'token',
        expires_at: profile.expires_at ?? null,
        scopes: scopes ?? null,
        storage: getSecretStorage(profile),
        // Present only when the profile held a browser login before. True when the
        // server confirms that login is closed, as `token_revoked` in `auth logout`.
        ...(previous ? { previous_token_revoked: previous !== 'open' } : {}),
      });
      this.warnPreviousLoginOpen(previous);
      return;
    }

    if (this.parsedFlags.quiet) return;

    const emailStr = profile.email ? ` (${profile.email})` : '';
    process.stderr.write(`✔ Подключён как: ${profile.user}${emailStr}  [${profile.type}]\n`);
    process.stderr.write(`  Профиль сохранён [${profileName}]\n`);
    if (scopes?.length) process.stderr.write(`  Права: ${scopes.length}\n`);

    // Where the token landed is a security fact the user cannot check any other
    // way, so it is said at login and not left to `auth status`.
    if (getSecretStorage(profile) === 'keyring') {
      process.stderr.write(`  Токен в хранилище ключей ОС\n`);
    } else {
      process.stderr.write(`  Токен в файле конфигурации (хранилище ключей недоступно)\n`);
    }

    // A bare `auth status` shows the token other commands would use: PACHCA_TOKEN
    // when it is set, or the active profile, which need not be the one just saved.
    const src = tokenSource({});
    const statusFlag = src.kind === 'profile' && src.profileName === profileName ? '' : ` --profile ${profileName}`;
    process.stderr.write(`  Состояние входа: pachca auth status${statusFlag}\n`);
    if (src.kind === 'env') {
      process.stderr.write(`  Пока задан PACHCA_TOKEN, команды используют его, а не профиль ${profileName}\n`);
    }

    if (previous === 'revoked') {
      process.stderr.write(`  Прежний вход профиля закрыт на сервере\n`);
    }
    this.warnPreviousLoginOpen(previous);
  }

  /**
   * Never let a replaced login look closed when it is not: it keeps working
   * until someone revokes it, and only the list in Pachca can do that now.
   */
  private warnPreviousLoginOpen(previous?: SessionRevocation): void {
    if (previous !== 'open' || this.parsedFlags.quiet) return;
    process.stderr.write(`⚠ Прежний вход профиля закрыть на сервере не удалось, он продолжает действовать.\n`);
    process.stderr.write(`  Отзовите его в Пачке: Интеграции > API, список «Токены CLI».\n`);
  }
}

/** Read a token piped into the command, so it never appears in the shell history. */
async function readTokenFromStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8').trim();
}
