import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Hook, Parser, type Command, type Interfaces } from '@oclif/core';
import semver from 'semver';
import ansis from 'ansis';
import {
  getActiveProfile,
  getDefaults,
  profileFlag,
  resolveToken,
  TokenNotFoundError,
  ProfileNotFoundError,
} from '../profiles.js';
import { ensureFreshToken, isSessionExpired } from '../token-refresh.js';
import { outputError } from '../output.js';
import { defaultOutputFormat, isInteractive } from '../utils.js';
import { detectIntrospectMode } from '../api-introspect.js';

/**
 * Read `--token` and `--profile` from argv the way oclif will read them, not by
 * looking for the spaced long forms.
 *
 * The command's own flag definitions decide what counts: `-p staging`,
 * `--profile staging`, `--profile=staging`, `-pstaging`, `--token=…`, a value
 * after `--` not being a flag at all, and a repeated flag being an error. Scanning
 * for `--profile ` missed all but the second form, so the hook refreshed one
 * profile while the command used another, and `--token=…` looked like no token.
 *
 * `undefined` means the argv does not parse. The command is about to fail on the
 * same argv with its own message, so the hook must stay out of the way instead of
 * reporting a missing token first.
 */
async function readAuthFlags(
  argv: string[],
  command: Command.Loadable,
): Promise<{ token?: string; profile?: string } | undefined> {
  const commandFlags = command.flags as Record<string, Command.Flag.Cached> | undefined;
  if (!commandFlags?.profile || !commandFlags.token) return {};

  // The cached flags carry everything the parser needs here: name, type, char and
  // aliases. They have no `parse`, so the two values come back as written — which
  // is what the command itself gets for a string flag.
  const input = commandFlags as unknown as Interfaces.FlagInput;
  try {
    const parsed = await Parser.parse(argv, { args: {}, flags: input, strict: false });
    const parsedFlags = parsed.flags as { token?: string; profile?: string };
    return { token: parsedFlags.token, profile: parsedFlags.profile };
  } catch {
    return undefined;
  }
}

/**
 * Resolve output format from argv before flags are parsed by oclif.
 */
function resolveOutputFromArgv(): string {
  if (process.argv.includes('--json')) return 'json';
  const outputIdx = Math.max(process.argv.indexOf('-o'), process.argv.indexOf('--output'));
  if (outputIdx !== -1) {
    const val = process.argv[outputIdx + 1];
    if (val && ['json', 'yaml', 'csv', 'table'].includes(val)) return val;
  }
  const defaults = getDefaults();
  if (defaults.output) return defaults.output;
  return defaultOutputFormat();
}

// Commands that don't require auth
const SKIP_AUTH = new Set([
  'auth:login',
  'auth:logout',
  'auth:list',
  'auth:switch',
  'auth:status',
  'auth:refresh',
  'config:set',
  'config:get',
  'config:list',
  'version',
  'doctor',
  'autocomplete',
  'commands',
  'introspect',
  'changelog',
  'upgrade',
  'help',
]);

const hook: Hook<'init'> = async function (opts) {
  const commandId = opts.id;
  if (!commandId) return;

  // Register update banner on process exit (fires even when command fails)
  if (isInteractive() && !process.env.PACHCA_SKIP_NEW_VERSION_CHECK) {
    const cacheDir = opts.config.cacheDir;
    const versionFile = path.join(cacheDir, 'version');
    const currentVersion = opts.config.version;

    process.on('exit', (code) => {
      // `currentVersion` is the version this process started as, so after a
      // finished `pachca upgrade` the banner would offer the version just installed.
      // A failed upgrade exits non-zero and keeps the banner.
      if (commandId === 'upgrade' && code === 0) return;
      try {
        if (fs.existsSync(versionFile)) {
          const cached = JSON.parse(fs.readFileSync(versionFile, 'utf-8'));
          const latest = cached.latest;
          if (latest && semver.valid(latest) && semver.valid(currentVersion) && semver.gt(latest, currentVersion)) {
            const box = [
              '',
              ansis.yellow(`╭${'─'.repeat(37)}╮`),
              ansis.yellow(`│  Доступна новая версия: ${latest.padEnd(12)}│`),
              ansis.yellow(`│  pachca upgrade${' '.repeat(21)}│`),
              ansis.yellow(`╰${'─'.repeat(37)}╯`),
              '',
            ].join('\n');
            process.stderr.write(box);
          }
        }
      } catch {
        // ignore
      }
    });

    // Background refresh if cache is stale (>1h)
    try {
      let shouldRefresh = true;
      if (fs.existsSync(versionFile)) {
        const stat = fs.statSync(versionFile);
        shouldRefresh = Date.now() - stat.mtimeMs > 60 * 60 * 1000;
      }
      if (shouldRefresh) {
        if (!fs.existsSync(cacheDir)) {
          fs.mkdirSync(cacheDir, { recursive: true });
        }
        const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'get-version.js');
        if (fs.existsSync(scriptPath)) {
          const child = spawn(process.execPath, [scriptPath, versionFile], { detached: true, stdio: 'ignore' });
          child.unref();
        }
      }
    } catch {
      // ignore
    }
  }

  // Skip auth for exempt commands
  if (SKIP_AUTH.has(commandId)) return;

  // `api ls` and `api <METHOD> <path> --describe|--spec|--docs` read the bundled
  // spec and never call the API, so an agent can study the API before signing in.
  if (commandId === 'api' && (opts.argv[0] === 'ls' || detectIntrospectMode(opts.argv))) return;

  // Skip auth when --help, --version, or --dry-run flag is passed
  if (process.argv.includes('--help') || process.argv.includes('-h')) return;
  if (process.argv.includes('--version')) return;
  if (process.argv.includes('--dry-run')) return;

  let cmd: Command.Loadable | undefined;
  try {
    cmd = opts.config.findCommand(commandId);
    if (cmd) {
      // Check custom metadata
      const pluginConfig = cmd as unknown as { requiresAuth?: boolean };
      if (pluginConfig.requiresAuth === false) return;
    }
  } catch {
    // Command not found — let oclif handle it
    return;
  }

  // Parse --token and --profile from argv for early auth check, the way the
  // command itself will read them. argv that does not parse is left to the
  // command to report.
  const argvFlags = cmd ? await readAuthFlags(opts.argv, cmd) : {};
  if (!argvFlags) return;
  const argvToken = argvFlags.token;
  const argvProfile = argvFlags.profile;

  // Verify auth exists, and renew an OAuth token that is about to run out.
  // An OAuth session lives an hour, so without this a long agent run would lose
  // access halfway through.
  try {
    const { profileName, profile } = resolveToken({ token: argvToken, profile: argvProfile });

    if (profileName && profile) {
      try {
        await ensureFreshToken(profileName, profile);
      } catch (error) {
        // A network hiccup during refresh is not worth blocking on: the command
        // runs with the current token and reports the real API error itself.
        if (!isSessionExpired(error)) return;

        // The server no longer renews this login: it was revoked (in the «Токены CLI»
        // list, by an admin) or ran out. Name the profile, like the 401 hint does,
        // so the command can be pasted as is.
        const relogin = `pachca auth login${profileFlag(profileName)}`;
        const format = resolveOutputFromArgv();
        if (format === 'json' || !process.stderr.isTTY) {
          outputError(
            {
              error: 'Session expired',
              type: 'PACHCA_AUTH_ERROR',
              code: null,
              hint: relogin,
            },
            format as 'json',
          );
        } else {
          process.stderr.write(`✗ Вход завершён или отозван. Войдите заново:\n\n`);
          process.stderr.write(`    ${relogin}\n`);
        }
        process.exit(3);
      }
    }
  } catch (error) {
    if (error instanceof TokenNotFoundError) {
      const format = resolveOutputFromArgv();
      if (format === 'json' || !process.stderr.isTTY) {
        outputError(
          { error: 'Token not found', type: 'PACHCA_AUTH_ERROR', code: null, hint: 'pachca auth login, or set PACHCA_TOKEN' },
          format as 'json',
        );
      } else {
        process.stderr.write(`✗ Токен не найден. Войдите в аккаунт:\n\n`);
        process.stderr.write(`  Вход через браузер:\n`);
        process.stderr.write(`    pachca auth login\n\n`);
        process.stderr.write(`  Готовым токеном (агент, CI):\n`);
        process.stderr.write(`    pachca auth login --token <ваш токен>\n`);
        process.stderr.write(`    либо переменная окружения PACHCA_TOKEN — без входа вообще\n\n`);
        process.stderr.write(`  Получить токен: https://dev.pachca.com/api/authorization\n`);
      }
      process.exit(3);
    }
    if (error instanceof ProfileNotFoundError) {
      const format = resolveOutputFromArgv();
      outputError(
        { error: `Profile "${error.profileName}" not found`, type: 'PACHCA_USAGE_ERROR', code: null, hint: 'pachca auth list' },
        format as 'json',
      );
      process.exit(2);
    }
  }
};

export default hook;
