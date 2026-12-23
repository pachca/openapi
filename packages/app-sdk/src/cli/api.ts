import { CliError, type Io } from './io.js';
import { LOGIN, outdatedCli, SETUP } from './setup.js';

export const DEFAULT_API = 'https://api.pachca.com/api/shared/v1';

export interface Api {
  url: string;
  profile?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly payload?: unknown,
    readonly lost = false,
    readonly text = message,
  ) {
    super(message);
  }
}

/** У входа CLI Пачки нет права, которое нужно методу. */
export class NoScope extends CliError {}

export const apiUrl = (io: Io): string => (io.env.PACHCA_API_URL || DEFAULT_API).replace(/\/+$/, '');

/** Настройки приложения в Пачке. С другим API адрес Пачки неизвестен. */
export const settingsUrl = (a: Api, app: string) => (a.url === DEFAULT_API ? `https://app.pachca.com/integrations/apps/${encodeURIComponent(app)}` : undefined);

export async function resolveApi(io: Io, flags: { profile?: string }): Promise<Api> {
  const r = await io.exec('pachca', ['--version']);
  if (r.missing) throw new CliError(`CLI Пачки не установлен.\n${SETUP}`);
  const outdated = outdatedCli(r.stdout);
  if (outdated) throw new CliError(outdated);
  return { url: apiUrl(io), profile: flags.profile };
}

const BY_ROLE = `Приложениями управляют владелец и администраторы пространства. Войдите под ними: ${LOGIN}`;

type CliErrorBody = {
  error?: string; code?: number | null; type?: string; message?: string; field?: string; scope?: string; validation_code?: string; payload?: unknown;
  errors?: { field?: string; message: string; code?: string }[];
};

export async function call<T>(io: Io, a: Api, method: string, path: string, body?: unknown, opts: { timeout?: number; retry?: false } = {}): Promise<T> {
  const [route, search = ''] = path.split('?', 2);
  const query = [...new URLSearchParams(search)].flatMap(([k, v]) => ['--query', `${k}=${v}`]);
  const args = [
    'api', method, route!, '-o', 'json', '--no-input', ...query,
    ...(body === undefined ? [] : ['--input', '-']),
    ...(opts.timeout ? ['--timeout', String(opts.timeout)] : []),
    ...(opts.retry === false ? ['--no-retry'] : []),
    ...(a.profile ? ['--profile', a.profile] : []),
  ];
  const r = await io.exec('pachca', args, {
    input: body === undefined ? undefined : JSON.stringify(body),
    env: a.url === DEFAULT_API ? undefined : { PACHCA_API_URL: a.url },
  });
  if (r.missing) throw new CliError(`CLI Пачки не установлен.\n${SETUP}`);
  if (r.status !== 0) throw toError(method, route!, r.stderr);
  const out = r.stdout.trim();
  if (!out || out === 'null') return undefined as T;
  const parsed = JSON.parse(out) as { data?: T } | null;
  return (parsed && typeof parsed === 'object' && 'data' in parsed ? parsed.data : parsed) as T;
}

/** Права apps:* вход получает, только когда пространству включён раздел «Приложения». */
const NO_SECTION =
  'Если вы уже владелец или администратор и вошли заново, а прав всё ещё нет, значит, пространству не включён раздел «Приложения». Его включают по запросу на https://pachca.com/custom-apps';

/** Подключённые боты приложения: здесь нужны не только права на приложения, а отказ может быть из-за самого бота. */
const BOTS_PATH = /^\/apps\/[^/]+\/bots(?:\/|$)/;

const botsScopeFix = (method: string, scope?: string) => {
  const need = method === 'GET' ? 'apps:read' : method === 'PUT' ? 'apps:write и bots:write' : 'apps:write или bots:write';
  return `${scope ? `У входа CLI Пачки нет права ${scope}. ` : ''}Для этой команды нужны права ${need}: войдите с ними (${LOGIN}) или назовите профиль, у которого они есть (--profile)`;
};

function toError(method: string, path: string, stderr: string): Error {
  const line = stderr.trim().split('\n').reverse().find((l) => l.startsWith('{'));
  let e: CliErrorBody = {};
  try {
    e = line ? (JSON.parse(line) as CliErrorBody) : {};
  } catch {
  }
  const said = e.errors?.length ? e.errors.map((x) => x.message).join(', ') : e.field === 'system' ? e.error?.replace(/^system: /, '') : e.error;
  const text = said || stderr.trim().slice(0, 300) || 'CLI Пачки завершился с ошибкой';
  const status = typeof e.code === 'number' ? e.code : 0;
  const code = e.validation_code ?? e.errors?.[0]?.code;
  const auth = e.type === 'PACHCA_AUTH_ERROR' || e.type === 'PACHCA_SCOPE_ERROR' || status === 401 || status === 403;
  const bots = BOTS_PATH.test(path);
  if (bots && e.type === 'PACHCA_SCOPE_ERROR') return new NoScope(`${method} ${path}: ${text}. ${botsScopeFix(method, e.scope)}`);
  if (auth && !code && !(bots && status === 403)) {
    const fix = e.message === 'role_forbidden'
      ? BY_ROLE
      : e.type === 'PACHCA_SCOPE_ERROR' || status === 403
        ? `У входа CLI Пачки нет прав apps:read и apps:write. Войдите владельцем или администратором: ${LOGIN}. ${NO_SECTION}`
        : `Нет входа в CLI Пачки или он истёк: ${LOGIN}`;
    return new CliError(`${method} ${path}: ${text}. ${fix}\n${SETUP}`);
  }
  // not_authorized это отказ по роли: приложениями управляют только владелец и администраторы, у автора особых прав нет
  if (status === 403 && code === 'not_authorized' && !bots && (path === '/apps' || path.startsWith('/apps/'))) {
    return new ApiError(`${method} ${path}: ${text}. ${BY_ROLE}`, status, code, e.payload, false, text);
  }
  const lost = e.type === 'PACHCA_TIMEOUT_ERROR' || e.type === 'PACHCA_NETWORK_ERROR' || status === 502 || status === 504;
  return new ApiError(`${method} ${path}: ${status ? `${status} ` : ''}${text}`, status, code, e.payload, lost, text);
}
