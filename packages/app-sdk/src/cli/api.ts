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

/** Входа или прав не хватило. */
export class AuthError extends CliError {
  constructor(
    message: string,
    /** `login`: нет входа, `access`: вход есть, а прав нет. */
    readonly kind: 'login' | 'access',
    /** Причина одной фразой, без инструкции. */
    readonly reason: string,
    /** Отказала сама Пачка. Иначе запрос до неё не дошёл. */
    readonly refused: boolean,
  ) {
    super(message);
  }
}

const noCli = () => new AuthError(`CLI Пачки не установлен.\n${SETUP}`, 'login', 'CLI Пачки не установлен', false);

export const apiUrl = (io: Io): string => (io.env.PACHCA_API_URL || DEFAULT_API).replace(/\/+$/, '');

/** Настройки приложения в Пачке. С другим API адрес Пачки неизвестен. */
export const settingsUrl = (a: Api, app: string) => (a.url === DEFAULT_API ? `https://app.pachca.com/integrations/apps/${encodeURIComponent(app)}` : undefined);

export async function resolveApi(io: Io, flags: { profile?: string }): Promise<Api> {
  const r = await io.exec('pachca', ['--version']);
  if (r.missing) throw noCli();
  const outdated = outdatedCli(r.stdout);
  if (outdated) throw new AuthError(outdated, 'login', outdated, false);
  return { url: apiUrl(io), profile: flags.profile };
}

const BY_ROLE = `Приложениями управляют владелец и администраторы пространства, а ещё сотрудники, которым владелец дал такое право. Войдите под одним из них: ${LOGIN}`;

type CliErrorBody = {
  error?: string; code?: number | null; type?: string; message?: string; field?: string; validation_code?: string; payload?: unknown;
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
  if (r.missing) throw noCli();
  if (r.status !== 0) throw toError(method, route!, r.stderr);
  const out = r.stdout.trim();
  if (!out || out === 'null') return undefined as T;
  const parsed = JSON.parse(out) as { data?: T } | null;
  return (parsed && typeof parsed === 'object' && 'data' in parsed ? parsed.data : parsed) as T;
}

/** Права apps:* вход получает, только когда пространству включён раздел «Приложения». */
const NO_SECTION =
  'Если вы владелец, администратор или получили право создавать приложения и вошли заново, а прав всё ещё нет, значит, пространству не включён раздел «Приложения». Его включают по запросу на https://pachca.com/custom-apps';

/** Так CLI Пачки говорит, что входа в нём нет: до Пачки запрос не дошёл. Истёкший или отозванный вход это уже её отказ. */
const NO_TOKEN = 'Token not found';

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
  if (auth && !code) {
    const refuse = (kind: AuthError['kind'], reason: string, fix: string) =>
      new AuthError(`${method} ${path}: ${text}. ${fix}\n${SETUP}`, kind, reason, text !== NO_TOKEN);
    if (e.message === 'role_forbidden') return refuse('access', 'у входа CLI Пачки нет права управлять приложениями', BY_ROLE);
    if (e.type === 'PACHCA_SCOPE_ERROR' || status === 403) {
      const reason = 'у входа CLI Пачки нет прав apps:read и apps:write';
      return refuse('access', reason, `${reason[0]!.toUpperCase()}${reason.slice(1)}. Войдите владельцем, администратором или сотрудником с правом создавать приложения: ${LOGIN}. ${NO_SECTION}`);
    }
    return refuse('login', 'нет входа в CLI Пачки или он истёк', `Нет входа в CLI Пачки или он истёк: ${LOGIN}`);
  }
  // not_authorized: у вошедшего нет права управлять этим приложением или создавать новые
  if (status === 403 && code === 'not_authorized' && (path === '/apps' || path.startsWith('/apps/'))) {
    return new ApiError(`${method} ${path}: ${text}. ${BY_ROLE}`, status, code, e.payload, false, text);
  }
  const lost = e.type === 'PACHCA_TIMEOUT_ERROR' || e.type === 'PACHCA_NETWORK_ERROR' || status === 502 || status === 504;
  return new ApiError(`${method} ${path}: ${status ? `${status} ` : ''}${text}`, status, code, e.payload, lost, text);
}
