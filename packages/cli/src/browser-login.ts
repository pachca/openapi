import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { getBaseUrl } from './client.js';
import {
  CLI_CLIENT_ID,
  OAuthError,
  exchangeAuthorizationCode,
  openBrowser,
  type TokenGrant,
} from './oauth.js';

export function hasLocalBrowser(env = process.env, platform = process.platform): boolean {
  if (env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY || env.CI) return false;
  return platform === 'darwin' || platform === 'win32' || Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);
}

function isLocalHttp(url: URL): boolean {
  return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
}

async function authorizationPage(issuer: string): Promise<URL> {
  const api = new URL(issuer);
  if (api.protocol !== 'https:' && !isLocalHttp(api)) {
    throw new OAuthError('invalid_issuer', 'Для входа нужен HTTPS или локальный API');
  }
  try {
    const response = await fetch(issuer + '/.well-known/oauth-authorization-server', {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new OAuthError('discovery_failed', 'Не удалось получить настройки входа', response.status);
    const metadata = (await response.json()) as { issuer: string; authorization_endpoint: string };
    const page = new URL(metadata.authorization_endpoint);
    if (
      metadata.issuer !== issuer ||
      (page.protocol !== 'https:' && !(isLocalHttp(page) && isLocalHttp(api))) ||
      page.username ||
      page.password ||
      page.hash
    ) {
      throw new OAuthError('invalid_response', 'Неверный адрес авторизации');
    }
    return page;
  } catch (error) {
    if (error instanceof OAuthError) throw error;
    throw new OAuthError('network_error');
  }
}

// Only a local setup failure falls back to a device code. Once the browser
// accepts the URL, denial, timeouts and exchange failures end this login.
export async function browserLogin(
  device?: string,
  launch = openBrowser,
  timeoutMs = 300_000,
): Promise<TokenGrant | undefined> {
  const issuer = new URL(getBaseUrl()).origin;
  const page = await authorizationPage(issuer);
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const server = createServer();
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  } catch {
    server.close();
    return undefined;
  }
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    return undefined;
  }
  const host = '127.0.0.1:' + address.port;
  const redirect = 'http://' + host + '/callback';
  page.search = new URLSearchParams({
    client_id: CLI_CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirect,
    state,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString();

  let timer: NodeJS.Timeout | undefined;
  let code: string | undefined;
  try {
    code = await new Promise<string | undefined>((resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new OAuthError(
              'login_timeout',
              'Время входа истекло. Повторите вход или используйте --device-code.',
            ),
          ),
        timeoutMs,
      );
      server.on('error', () => reject(new OAuthError('callback_failed')));
      server.on('request', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Referrer-Policy', 'no-referrer');
        if (req.method !== 'GET' || req.headers.host !== host || !req.url?.startsWith('/callback?')) {
          res.writeHead(404).end();
          return;
        }
        const query = new URLSearchParams(req.url.slice('/callback?'.length));
        const codes = query.getAll('code');
        const errors = query.getAll('error');
        if (
          query.getAll('state').length !== 1 ||
          query.get('state') !== state ||
          query.getAll('iss').length !== 1 ||
          query.get('iss') !== issuer ||
          codes.length + errors.length !== 1 ||
          !(codes[0] || errors[0])
        ) {
          res.writeHead(400).end('Некорректный ответ авторизации.');
          return;
        }
        if (errors.length) {
          res.end('Вход отменён. Вернитесь в терминал.');
          reject(new OAuthError('access_denied'));
          return;
        }
        res.end('Ответ получен. Вернитесь в терминал, чтобы проверить результат входа.');
        resolve(codes[0]);
      });
      launch(page.href).then(
        (opened) => {
          if (!opened) resolve(undefined);
        },
        () => resolve(undefined),
      );
    });
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
  if (!code) return undefined;
  return exchangeAuthorizationCode(code, verifier, redirect, device);
}
