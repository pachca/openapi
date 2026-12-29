import { handlersOf, type BuiltFunctions } from '../app.js';
import { plainText, usedFunctions, type LiveFunction } from '../build/apps.js';
import { BuildError } from '../build/internal.js';
import { limitsOf, usedLimitsText, type KnownLimits, type LoadLimits } from '../build/limits.js';
import { ApiError, apiUrl, AuthError, call, settingsUrl, type Api } from './api.js';
import { CliError, EXIT, type Io } from './io.js';
import { modeOf, target } from './state.js';
import { INSTALL, LOGIN } from './setup.js';
import { quote } from './text.js';

/** Приложение из `GET /apps/{id}`. Поля как в ответе API, в snake_case. */
interface OtherApp {
  name: string;
  version: number;
  bot_id?: number | null;
}

type Rule = { users?: number[]; tags?: number[]; chats?: number[]; roles?: string[] };
type Audience = { key: string; rules: Rule[] };

/** Сверка идёт в каждом `check`: Пачку, которая не отвечает, дольше не ждём и запрос не повторяем. */
const VERIFY_TIMEOUT = 5;

const appPath = (id: string, sub = '') => `/apps/${encodeURIComponent(id)}${sub}`;
const missing = (e: unknown) => e instanceof ApiError && e.status === 404;
/** Сверить не вышло из-за входа: нет CLI Пачки, входа или прав. Остальное значит, что Пачка не ответила. */
const needsLogin = (e: unknown) => e instanceof CliError || (e instanceof ApiError && (e.status === 401 || e.status === 403));

const contractOf = (name: string) => `контракт ${name}App`;

type Live = Map<string, { id: string; functions: LiveFunction[] }>;

/** Чего не удалось сверить с Пачкой и почему. */
type Skipped = (what: string, e: unknown) => undefined;

/**
 * Один снимок на команду, в том числе для двух фаз ship. Сохранённый контракт подходит, только когда Пачку не спросить: нет сети
 * или входа. Её отказ останавливает проверку.
 */
export function contractLoader(io: Io, api: () => Promise<Api>, required = false, skipped?: Skipped) {
  const live: Live = new Map();
  let resolved: Promise<Api> | undefined;
  async function loadContract(id: string, name: string) {
    const saved = live.get(name);
    if (saved) {
      if (saved.id !== id) throw new BuildError(`apps.ts: изменился id ${name}App во время сборки`);
      return saved.functions;
    }
    try {
      const a = await (resolved ??= api());
      if (modeOf(io.cwd, a.url, id) !== undefined) throw new BuildError(`apps.ts: ${id} — само приложение, его функции вызывают через calls`);
      const functions = await call<LiveFunction[]>(io, a, 'GET', appPath(id, '/contract'), undefined, { timeout: VERIFY_TIMEOUT, retry: false });
      if (!Array.isArray(functions)) throw new BuildError(`${name}App: API не вернул контракт функций`);
      live.set(name, { id, functions });
      return functions;
    } catch (e) {
      if (missing(e)) throw new BuildError(`${name}App (${id}): приложения нет в этом пространстве или у него нет версии`);
      const lost = e instanceof ApiError && e.lost;
      if (!required && (lost || (e instanceof AuthError && !e.refused))) {
        skipped?.(contractOf(name), e);
        return lost ? undefined : (e as AuthError);
      }
      if (lost) throw new CliError(`${(e as ApiError).message}\n${name}App: для публикации нужно проверить контракт онлайн`, EXIT.network);
      throw e;
    }
  }
  return { live, loadContract };
}

/** Приложение папки. Нет, пока оно не создано. */
async function ownApp(io: Io, a: Api, opts: { mode: string; app?: string }): Promise<OtherApp | undefined> {
  const { id, pending } = target(io.cwd, a.url, opts);
  if (!id || pending) return undefined;
  return call<OtherApp>(io, a, 'GET', appPath(id)).catch((e: unknown) => {
    if (missing(e)) return undefined;
    throw e;
  });
}

const EMPLOYEES: Rule[] = [{ roles: ['owner', 'admin', 'user'] }];
const lists = (rules: Rule[], bot: number) => rules.some((r) => r.users?.includes(bot));
const withBot = (rules: Rule[], bot: number) => quote(JSON.stringify([...rules, { users: [bot] }]));

export interface BotAccess {
  /** Функции, которые боту не открыты. */
  closed: string[];
  /** Команды CLI Пачки, которые их откроют: правила приложения сейчас плюс бот. */
  commands: string[];
}

/**
 * Каких функций приложения бот не вызовет и чем это исправить. Бота в аудиторию добавляют поимённо, `rules: null` (все сотрудники)
 * его не включает. Доступ команда только показывает: меняет его человек.
 */
export async function botAccess(io: Io, a: Api, id: string, bot: number, functions: LiveFunction[]): Promise<BotAccess> {
  if (!functions.length) return { closed: [], commands: [] };
  const [access, audiences] = await Promise.all([
    call<{ rules: Rule[] | null }>(io, a, 'GET', appPath(id, '/access')),
    functions.some((f) => f.audiences.length) ? call<Audience[]>(io, a, 'GET', appPath(id, '/audiences')) : [],
  ]);
  const inDefault = lists(access.rules ?? [], bot);
  const rules = new Map((audiences ?? []).map((x) => [x.key, x.rules ?? []]));
  // Функция открыта каждому, кто входит хотя бы в одну её аудиторию: хватит первой
  const need = new Map<string, Rule[]>();
  const closed = functions.filter((f) => {
    const barred = f.audiences.length > 0 && !f.audiences.some((x) => lists(rules.get(x) ?? [], bot));
    if (barred) need.set(f.audiences[0]!, rules.get(f.audiences[0]!) ?? []);
    return barred || !inDefault;
  });
  return {
    closed: closed.map((f) => f.fn),
    commands: [
      ...(inDefault ? [] : [`pachca apps update-access ${quote(id)} --rules ${withBot(access.rules ?? EMPLOYEES, bot)}`]),
      ...[...need].map(([key, r]) => `pachca apps update-audience ${quote(id)} ${quote(plainText(key))} --rules ${withBot(r, bot)}`),
    ],
  };
}

/** Функции стороны `bot` по привязкам, которые удалось сверить. */
const calledByBot = (functions: BuiltFunctions, live: Live) =>
  [...usedFunctions(functions, 'bot')].filter(([name, fns]) => fns.size && live.has(name)).sort(([x], [y]) => (x < y ? -1 : 1));

/** Функции другого приложения, закрытые боту. Команды с правилами доступа видит только тот, кто запустил проверку. */
interface Closed {
  app: string;
  fns: string[];
  text: string;
  fix: string;
}

/** Какие функции стороны `bot` закрыты боту `bot` и какие команды их откроют, по строке на привязку. */
async function closedToBot(io: Io, a: Api, bot: number, functions: BuiltFunctions, live: Live): Promise<Closed[]> {
  const out: Closed[] = [];
  for (const [name, fns] of calledByBot(functions, live)) {
    const { id, functions: available } = live.get(name)!;
    const { closed, commands } = await botAccess(io, a, id, bot, available.filter((f) => fns.has(f.fn)));
    if (!closed.length) continue;
    out.push({
      app: name, fns: closed,
      text: `боту ${bot} не ${closed.length > 1 ? 'открыты' : 'открыта'} ${closed.join(', ')} (${name}), вызовы получат platform_not_in_audience`,
      fix: `Владелец или администратор выполняет:\n${commands.map((x) => `      ${x}`).join('\n')}`,
    });
  }
  return out;
}

/** Проверить обе аудитории бота до загрузки, включая первую публикацию. */
export async function requireBotAccess(io: Io, a: Api, opts: { mode: string; app?: string }, functions: BuiltFunctions, live: Live, log: (m: string) => void, same: string): Promise<boolean> {
  if (!calledByBot(functions, live).length) return true;
  let closed: Closed[];
  try {
    const app = await ownApp(io, a, opts);
    if (!app?.bot_id) throw new CliError('Не найден бот приложения. Создайте приложение перед публикацией.', EXIT.check);
    closed = await closedToBot(io, a, app.bot_id, functions, live);
  } catch (e) {
    if (!(e instanceof ApiError) || needsLogin(e)) throw e;
    throw new CliError(`${e.message}\n\nДоступ бота к функциям других приложений не проверен. Повторите ту же команду: ${same}`, EXIT.network);
  }
  if (!closed.length) return true;
  const problems = closed.map(({ text, fix }) => `${text}. ${fix}`);
  for (const p of problems) log(p);
  throw new CliError('Функции других приложений закрыты боту: откройте доступ командами выше и повторите', EXIT.refused, { problems });
}

/** Подключённый бот: что просит код и что выдали в Пачке. */
export interface BotLink {
  name: string;
  /** Права из `bot({ scopes })`. Активируется всё объявление, даже если функции берут только часть прав. */
  scopes: readonly string[];
  /** Функции и шаги, которые обращаются к боту, и права, которые им нужны (`pachca.as`). */
  users: { at: string; scopes: readonly string[] }[];
  connected: boolean;
  /** Имя бота в Пачке, пока он подключён. */
  bot?: string;
  /** Права, которых подключению не выдали. */
  missing: string[];
}

type BuiltBots = Readonly<Record<string, { scopes: readonly string[] }>> | undefined;

/** Подключения ботов из кода рядом с тем, что о них знает Пачка. Хватает права `apps:read`. */
export async function botLinks(io: Io, a: Api, id: string, bots: BuiltBots, functions: BuiltFunctions): Promise<BotLink[]> {
  const declared = Object.entries(bots ?? {});
  if (!declared.length) return [];
  const handlers = Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f));
  const list = await call<{ name: string; bot_name?: string | null; scopes: string[]; active: boolean }[]>(io, a, 'GET', appPath(id, '/bots'), undefined, { timeout: VERIFY_TIMEOUT, retry: false });
  return declared.map(([name, { scopes }]) => {
    const live = list.find((b) => b.name === name && b.active);
    return {
      name, scopes,
      users: handlers.flatMap((h) => (h.pachca?.as?.[name] ? [{ at: h.at, scopes: h.pachca.as[name] }] : [])),
      connected: Boolean(live),
      ...(live?.bot_name ? { bot: live.bot_name } : {}),
      missing: scopes.filter((s) => !live?.scopes.includes(s)),
    };
  });
}

/** Подключение одной строкой: «quiz (Викторина), права messages:create». */
export const linkText = (b: BotLink) => `${b.name}${b.bot ? ` (${b.bot})` : ''}, права ${b.scopes.filter((s) => !b.missing.includes(s)).join(', ')}`;

/** Чего не хватает подключениям: код отказа платформы, бот, функции, которые его ждут, кто и где это исправит. */
export function botProblems(a: Api, id: string, links: readonly BotLink[]): string[] {
  const url = settingsUrl(a, id);
  const who = `Подключает его владелец или администратор, который управляет приложением и токенами этого бота, в настройках приложения, вкладка «Связи»${url ? `: ${url}` : ''}`;
  const needed = (at: string[]) => (at.length ? `. Нужно для ${at.join('; ')}` : '');
  return links.flatMap((b) => {
    if (!b.connected) return [`bot_not_connected: бот ${b.name} не подключён${needed(b.users.map((u) => u.at))}. ${who}`];
    if (!b.missing.length) return [];
    const at = b.users.filter((u) => u.scopes.some((s) => b.missing.includes(s))).map((u) => u.at);
    return [`bot_scope_missing: подключению бота ${b.name} не выданы права ${b.missing.join(', ')}${needed(at)}. Уберите их из bot(...) или подключите бота заново. ${who}`];
  });
}

/** Лимиты, которые действуют у приложения папки. Без ответа `check` берёт сохранённые или значения по умолчанию. */
export function limitsLoader(io: Io, api: () => Promise<Api>, opts: { mode: string; app?: string }, skipped: Skipped): LoadLimits {
  return async () => {
    const { id, pending } = target(io.cwd, apiUrl(io), opts);
    if (!id || pending) return skipped(LIMITS, NO_APP);
    try {
      const limits = limitsOf(await call(io, await api(), 'GET', appPath(id, '/limits'), undefined, { timeout: VERIFY_TIMEOUT, retry: false }));
      return limits ?? skipped(LIMITS, new Error('в ответе нет лимитов'));
    } catch (e) {
      return skipped(LIMITS, e);
    }
  };
}

const LIMITS = 'лимиты пространства';
const NO_APP = Symbol('приложение ещё не создано');

/** Почему часть проверки не выполнена. */
export interface OnlineReason {
  /** `login` нет входа, `access` вход есть, а прав нет, `app` приложение ещё не создано, `network` Пачка не ответила. */
  kind: 'login' | 'access' | 'app' | 'network';
  text: string;
  /** Кто это исправит и чем. */
  who: string;
  /** Что из-за этого не сверено. */
  unchecked: string[];
}

/** Чего приложению не хватает по ответам Пачки: `access` функция закрыта боту, `binding` бот не подключён. С этим версию не загрузить. */
export interface OnlineProblem {
  kind: 'access' | 'binding';
  text: string;
  /** Команды, которые это исправят. В отчёт для других они не входят: в них состав аудиторий чужого приложения. */
  fix?: string;
}

export interface OnlineCheck {
  /** `full` сверено всё, `partial` часть, `skipped` ничего. */
  status: 'full' | 'partial' | 'skipped';
  reasons: OnlineReason[];
  problems: OnlineProblem[];
  /** Подключения ботов. `null`, если сверить их не вышло. */
  bots: BotLink[] | null;
  /** Привязки, контракт которых отдала Пачка: остальные взяты из сохранённых. */
  live: string[];
  /** Функции других приложений, закрытые боту этого, по привязке. `null`, если доступ не сверен. */
  closed: Readonly<Record<string, string[]>> | null;
  /** Лимиты получены этой проверкой. */
  freshLimits: boolean;
}

function reasonOf(e: unknown): Omit<OnlineReason, 'unchecked'> {
  if (e === NO_APP) return { kind: 'app', text: 'приложение ещё не создано', who: 'Создаст его первая загрузка: npx pachca-app ship' };
  if (e instanceof AuthError && e.kind === 'login')
    return { kind: 'login', text: e.reason, who: `Войти может владелец или администратор пространства либо сотрудник с правом создавать приложения: ${INSTALL}, затем ${LOGIN}` };
  if (needsLogin(e) || missing(e))
    return { kind: 'access', text: e instanceof AuthError ? e.reason : (e as Error).message, who: 'Доступ есть у владельца и администраторов пространства и у сотрудников с правом создавать приложения: войдите под одним из них или попросите их' };
  const failed = e instanceof ApiError && !e.lost && e.status > 0;
  return { kind: 'network', text: `${failed ? 'Пачка ответила ошибкой' : 'Пачка не ответила'}: ${(e as Error).message}`, who: 'Повторите npx pachca-app check позже' };
}

/** Причина одной строкой: что случилось, что не сверено и кто это исправит. */
export const reasonText = (r: OnlineReason, limits?: KnownLimits): string =>
  `${r.text}. Не сверено: ${r.unchecked.map((what) => (what === LIMITS && limits ? `${what} (${usedLimitsText(limits)})` : what)).join(', ')}. ${r.who}`;

/** Онлайн-часть `check`: свежие контракты, лимиты, доступ и подключения ботов. Чего сверить не вышло, остаётся в итоге с причиной. */
export function onlineCheck(io: Io, api: () => Promise<Api>, opts: { mode: string; app?: string }) {
  let resolved: Promise<Api> | undefined;
  const connect = () => (resolved ??= api());
  const reasons: OnlineReason[] = [];
  const problems: OnlineProblem[] = [];
  let links: BotLink[] | null = null;
  let closed: Record<string, string[]> | null = null;
  let checked = 0;
  let freshLimits = false;
  const skipped: Skipped = (what, e) => {
    const reason = reasonOf(e);
    const same = reasons.find((r) => r.kind === reason.kind);
    if (same) same.unchecked.push(what);
    else reasons.push({ ...reason, unchecked: [what] });
    return undefined;
  };
  const contracts = contractLoader(io, connect, false, skipped);
  const loadLimits = limitsLoader(io, connect, opts, skipped);

  /** Подключения ботов и доступ бота приложения к функциям других приложений. */
  async function checkBots(functions: BuiltFunctions, bots: BuiltBots): Promise<void> {
    const byBot = [...usedFunctions(functions, 'bot')].filter(([, fns]) => fns.size).map(([name]) => name);
    for (const name of byBot.filter((n) => !contracts.live.has(n))) reasons.find((r) => r.unchecked.includes(contractOf(name)))?.unchecked.push(`доступ бота к ${name}App`);
    const connected = Object.keys(bots ?? {}).length > 0;
    const verified = byBot.some((n) => contracts.live.has(n));
    if (!connected && !verified) return;
    const what = [...(connected ? ['подключения ботов'] : []), ...(verified ? ['доступ бота к другим приложениям'] : [])].join(', ');
    try {
      const { id, pending } = target(io.cwd, apiUrl(io), opts);
      if (!id || pending) return skipped(what, NO_APP);
      const a = await connect();
      if (connected) {
        links = await botLinks(io, a, id, bots, functions);
        problems.push(...botProblems(a, id, links).map((text) => ({ kind: 'binding' as const, text })));
      }
      if (verified) {
        const own = await ownApp(io, a, opts);
        if (!own?.bot_id) return skipped('доступ бота к другим приложениям', NO_APP);
        const barred = await closedToBot(io, a, own.bot_id, functions, contracts.live);
        closed = Object.fromEntries(barred.map(({ app, fns }) => [app, fns]));
        problems.push(...barred.map(({ text, fix }) => ({ kind: 'access' as const, text, fix })));
      }
      checked++;
    } catch (e) {
      if (!(e instanceof ApiError || e instanceof CliError)) throw e;
      skipped(what, e);
    }
  }

  return {
    loadContract: contracts.loadContract,
    loadLimits: async () => {
      const limits = await loadLimits();
      freshLimits = limits !== undefined;
      if (freshLimits) checked++;
      return limits;
    },
    checkBots,
    result: (): OnlineCheck => ({
      status: !reasons.length ? 'full' : checked || contracts.live.size ? 'partial' : 'skipped',
      reasons,
      problems,
      bots: links,
      live: [...contracts.live.keys()],
      closed,
      freshLimits,
    }),
  };
}
