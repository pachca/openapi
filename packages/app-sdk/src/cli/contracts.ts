import type { BuiltFunctions } from '../app.js';
import { plainText, usedFunctions } from '../build/apps.js';
import { BuildError } from '../build/internal.js';
import type { AppFunctionContract } from '../generated/pachca.js';
import { ApiError, call, type Api } from './api.js';
import { CliError, EXIT, type Io } from './io.js';
import { modeOf, target } from './state.js';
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

type Live = Map<string, { id: string; functions: AppFunctionContract[] }>;

/** Один снимок на команду, в том числе для двух фаз ship. Только сетевой сбой разрешает локальный кеш. */
export function contractLoader(io: Io, api: () => Promise<Api>, required = false) {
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
      const functions = await call<AppFunctionContract[]>(io, a, 'GET', appPath(id, '/contract'), undefined, { timeout: VERIFY_TIMEOUT, retry: false });
      if (!Array.isArray(functions)) throw new BuildError(`${name}App: API не вернул контракт функций`);
      live.set(name, { id, functions });
      return functions;
    } catch (e) {
      if (missing(e)) throw new BuildError(`${name}App (${id}): приложения нет в этом пространстве или у него нет версии`);
      if (e instanceof ApiError && e.lost) {
        if (!required) return undefined;
        throw new CliError(`${e.message}\n${name}App: для публикации нужно проверить контракт онлайн`, EXIT.network);
      }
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
export async function botAccess(io: Io, a: Api, id: string, bot: number, functions: AppFunctionContract[]): Promise<BotAccess> {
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

/** Какие функции стороны `bot` закрыты боту `bot` и какие команды их откроют, по строке на привязку. */
async function closedToBot(io: Io, a: Api, bot: number, functions: BuiltFunctions, live: Live): Promise<string[]> {
  const out: string[] = [];
  for (const [name, fns] of calledByBot(functions, live)) {
    const { id, functions: available } = live.get(name)!;
    const { closed, commands } = await botAccess(io, a, id, bot, available.filter((f) => fns.has(f.fn)));
    if (closed.length) out.push(`боту ${bot} не ${closed.length > 1 ? 'открыты' : 'открыта'} ${closed.join(', ')} (${name}), вызовы получат not_in_audience. Владелец или администратор выполняет:\n${commands.map((x) => `      ${x}`).join('\n')}`);
  }
  return out;
}

/** Проверить обе аудитории бота до загрузки, включая первую публикацию. */
export async function requireBotAccess(io: Io, a: Api, opts: { mode: string; app?: string }, functions: BuiltFunctions, live: Live, log: (m: string) => void, same: string): Promise<boolean> {
  if (!calledByBot(functions, live).length) return true;
  let closed: string[];
  try {
    const app = await ownApp(io, a, opts);
    if (!app?.bot_id) throw new CliError('Не найден бот приложения. Создайте приложение перед публикацией.', EXIT.check);
    closed = await closedToBot(io, a, app.bot_id, functions, live);
  } catch (e) {
    if (!(e instanceof ApiError) || needsLogin(e)) throw e;
    throw new CliError(`${e.message}\n\nДоступ бота к функциям других приложений не проверен. Повторите ту же команду: ${same}`, EXIT.network);
  }
  if (!closed.length) return true;
  for (const p of closed) log(p);
  throw new CliError('Функции других приложений закрыты боту: откройте доступ командами выше и повторите', EXIT.refused, { problems: closed });
}

// Активируется всё объявление bot(...), даже если текущая функция использует только часть запрошенных прав.
export async function connectedBotProblems(io: Io, api: Api, id: string | undefined, bots: Readonly<Record<string, { scopes: readonly string[] }>> | undefined): Promise<string[]> {
  const links = Object.entries(bots ?? {});
  if (!links.length) return [];
  if (!id) return ['Подключения ботов не проверены: у приложения ещё нет id'];
  const list = await call<{ name: string; scopes: string[]; active: boolean }[]>(io, api, 'GET', appPath(id, '/bots'), undefined, { timeout: VERIFY_TIMEOUT, retry: false });
  return links.flatMap(([name, { scopes }]) => {
    const bot = list.find((b) => b.name === name);
    if (!bot?.active) return [`Бот ${name} не подключён. Попросите администратора с правом выпуска токена подключить бота в настройках приложения.`];
    return scopes.filter((s) => !bot.scopes.includes(s)).map((s) => `Подключению бота ${name} не выдано право ${s}. Уберите его из объявления или попросите администратора расширить доступ.`);
  });
}
