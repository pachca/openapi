import { spawn, spawnSync } from 'node:child_process';
import * as os from 'node:os';
import { getBaseUrl } from './client.js';

/** Uses the global timer on purpose: `node:timers/promises` is not fakeable in tests. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * OAuth device authorization grant (RFC 8628) against Pachca.
 *
 * The CLI is a public client: it ships no secret and identifies itself with a
 * fixed `client_id`. Protection comes from the code never leaving the user's
 * own screen: the CLI prints the address and the code apart and never a link
 * with the code in it.
 */
export const CLI_CLIENT_ID = 'pachca_cli';

const DEVICE_CODE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

/** Backend enforces a floor of 5 seconds between polls. */
const MIN_POLL_INTERVAL_SECONDS = 5;

/** RFC 8628: on `slow_down` the client raises its interval by 5 seconds. */
const SLOW_DOWN_STEP_SECONDS = 5;

/** The backend keeps a device name of at most this many characters. */
const DEVICE_NAME_MAX_LENGTH = 255;

export interface DeviceCodeGrant {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface TokenGrant {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export class OAuthError extends Error {
  constructor(
    public code: string,
    public description?: string,
    public status?: number,
  ) {
    super(description || code);
    this.name = 'OAuthError';
  }
}

function oauthUrl(endpoint: string): string {
  return `${getBaseUrl()}/oauth/${endpoint}`;
}

async function postForm(endpoint: string, params: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(oauthUrl(endpoint), {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams(params).toString(),
    });
  } catch (error) {
    throw new OAuthError('network_error', (error as Error).message);
  }

  // Reading the body is a second trip over the network and fails on its own when
  // the connection drops mid-response. Outside this guard it surfaced as a raw
  // TypeError and killed a login that only needed another poll.
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw new OAuthError('network_error', (error as Error).message);
  }

  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const record = (body ?? {}) as Record<string, unknown>;
    const code = typeof record.error === 'string' ? record.error : `http_${response.status}`;
    const description =
      typeof record.error_description === 'string' ? record.error_description : undefined;
    throw new OAuthError(code, description, response.status);
  }

  return body;
}

/**
 * What the token list on the «API» page calls this login.
 *
 * Every login is a row there, revoked one by one, so the rows have to tell
 * machines apart: the machine name, plus the profile unless it is the default —
 * two logins from one laptop differ by nothing else. The page joins a row's
 * fields with « · », so the profile goes in parentheses rather than after one.
 */
export function deviceName(profile: string, hostname: string = os.hostname()): string | undefined {
  const machine = hostname.trim().replace(/\.local$/i, '');
  const name = profile === 'default' ? machine : machine ? `${machine} (${profile})` : profile;
  // Counted in characters, as the backend counts them, so a cut never splits one.
  return Array.from(name).slice(0, DEVICE_NAME_MAX_LENGTH).join('') || undefined;
}

/**
 * Step 1 — ask the server for a device code and the code the user types in.
 *
 * A server older than device names drops the extra parameter without a word,
 * so it is sent regardless of which server the CLI talks to.
 */
export async function requestDeviceCode(device?: string): Promise<DeviceCodeGrant> {
  const params: Record<string, string> = { client_id: CLI_CLIENT_ID };
  if (device) params.device_name = device;

  const body = (await postForm('device_authorization', params)) as Partial<DeviceCodeGrant> | null;

  if (!body?.device_code || !body.user_code || !body.verification_uri) {
    throw new OAuthError('invalid_response', 'Сервер вернул неполный ответ на запрос кода');
  }

  return {
    device_code: body.device_code,
    user_code: body.user_code,
    verification_uri: body.verification_uri,
    expires_in: body.expires_in ?? 600,
    interval: Math.max(body.interval ?? MIN_POLL_INTERVAL_SECONDS, MIN_POLL_INTERVAL_SECONDS),
  };
}

export async function exchangeAuthorizationCode(
  code: string,
  verifier: string,
  redirectUri: string,
  device?: string,
): Promise<TokenGrant> {
  const body = (await postForm('token', {
    grant_type: 'authorization_code',
    client_id: CLI_CLIENT_ID,
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
    ...(device ? { device_name: device } : {}),
  })) as Partial<TokenGrant> | null;
  if (!body?.access_token || !body.refresh_token) {
    throw new OAuthError('invalid_response', 'Сервер вернул неполный ответ при обмене кода');
  }
  return body as TokenGrant;
}

async function exchangeDeviceCode(deviceCode: string): Promise<TokenGrant> {
  const body = (await postForm('token', {
    grant_type: DEVICE_CODE_GRANT,
    client_id: CLI_CLIENT_ID,
    device_code: deviceCode,
  })) as Partial<TokenGrant> | null;

  if (!body?.access_token) {
    throw new OAuthError('invalid_response', 'Сервер вернул ответ без токена');
  }
  return body as TokenGrant;
}

/**
 * Step 2 — poll until the user confirms in the browser.
 *
 * `slow_down` and a throttled `429` both mean the same thing to us: back off and
 * keep waiting. Everything else (`expired_token`, `access_denied`) ends the wait.
 */
export async function pollForToken(grant: DeviceCodeGrant): Promise<TokenGrant> {
  let interval = grant.interval;
  const deadline = Date.now() + grant.expires_in * 1000;

  while (Date.now() < deadline) {
    await delay(interval * 1000);

    try {
      return await exchangeDeviceCode(grant.device_code);
    } catch (error) {
      if (!(error instanceof OAuthError)) throw error;

      if (error.code === 'authorization_pending') continue;
      if (error.code === 'slow_down' || error.status === 429) {
        interval += SLOW_DOWN_STEP_SECONDS;
        continue;
      }
      // A blip on one poll is not a failed login: the person is still in the
      // browser and there are minutes of deadline left. Give up only when the
      // code actually expires.
      if (error.code === 'network_error') continue;
      throw error;
    }
  }

  throw new OAuthError('expired_token', 'Код подтверждения истёк');
}

/**
 * Put out an access token server-side (RFC 7009).
 *
 * The endpoint only accepts self-revocation: the same access token must arrive
 * both in the body and as the bearer, and it must belong to the CLI's public
 * client. A refresh token is refused here: the CLI does not know the client's
 * real `client_id`, and self-revocation compares the body with the bearer.
 *
 * `true` proves the revocation only for a live token. The server answers `200`
 * to an expired one too, yet leaves its record and refresh token untouched.
 * Pass a token known to be live — `revokeSession` in `token-refresh.ts` does.
 * Returns false when the server declined or could not be reached.
 */
export async function revokeToken(token: string): Promise<boolean> {
  try {
    const response = await fetch(oauthUrl('revoke'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: new URLSearchParams({ token }).toString(),
    });
    return response.ok;
  } catch {
    // Offline logout is a normal thing to do. The profile still goes away.
    return false;
  }
}

/** Exchange a stored refresh token for a fresh access token. */
export async function refreshAccessToken(refreshToken: string): Promise<TokenGrant> {
  const body = (await postForm('token', {
    grant_type: 'refresh_token',
    client_id: CLI_CLIENT_ID,
    refresh_token: refreshToken,
  })) as Partial<TokenGrant> | null;

  if (!body?.access_token) {
    throw new OAuthError('invalid_response', 'Сервер вернул ответ без токена');
  }
  return body as TokenGrant;
}

/**
 * Copy the confirmation code to the clipboard. Best effort: no clipboard tool is
 * a normal state on a server, and the code is printed anyway.
 */
export function copyToClipboard(text: string): boolean {
  const candidates: [string, string[]][] =
    process.platform === 'darwin'
      ? [['pbcopy', []]]
      : process.platform === 'win32'
        ? [['clip', []]]
        : [
            ['wl-copy', []],
            ['xclip', ['-selection', 'clipboard']],
            ['xsel', ['--clipboard', '--input']],
          ];

  for (const [command, args] of candidates) {
    try {
      const result = spawnSync(command, args, { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
      if (!result.error && result.status === 0) return true;
    } catch {
      // try the next tool
    }
  }
  return false;
}

// Pass the URL as one argument without invoking a shell, including on Windows.
export async function openBrowser(url: string): Promise<boolean> {
  if (!URL.canParse(url) || !['https:', 'http:'].includes(new URL(url).protocol)) return false;
  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', url]
      : process.platform === 'win32'
        ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
        : ['xdg-open', url];

  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    // Some desktop launchers stay alive for the lifetime of the browser.
    const timer = setTimeout(() => resolve(true), 3000);
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      resolve(ok);
    };
    child.once('error', () => finish(false));
    child.once('exit', (code) => finish(code === 0));
    child.unref();
  });
}
