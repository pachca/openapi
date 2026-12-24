import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_ID, type BuiltFunctions } from '../app.js';
import { bindingProblem, compatible, contractId, FUNCTION_NAME, plainText, readContracts, usedFunctions, type AppContract, type ContractFunction } from '../build/apps.js';
import { declarations } from '../build/index.js';
import type { AppFunctionContract } from '../generated/pachca.js';
import { ApiError, call, resolveApi, type Api } from './api.js';
import { CliError, colors, EXIT, warn, type Io } from './io.js';
import { modeOf, target } from './state.js';
import { plural, quote } from './text.js';

/** Приложение из `GET /apps/{id}`. Поля как в ответе API, в snake_case. */
interface OtherApp {
  name: string;
  version: number;
  bot_id?: number | null;
}

type Rule = { users?: number[]; tags?: number[]; chats?: number[]; roles?: string[] };
type Audience = { key: string; rules: Rule[] };

const OPEN_KINDS = new Set<string>(['query', 'mutation', 'action', 'job']);
/** Сверка идёт в каждом `check`: Пачку, которая не отвечает, дольше не ждём и запрос не повторяем. */
const VERIFY_TIMEOUT = 5;

const appPath = (id: string, sub = '') => `/apps/${encodeURIComponent(id)}${sub}`;
const missing = (e: unknown) => e instanceof ApiError && e.status === 404;
/** Сверить не вышло из-за входа: нет CLI Пачки, входа или прав. Остальное значит, что Пачка не ответила. */
const needsLogin = (e: unknown) => e instanceof CliError || (e instanceof ApiError && (e.status === 401 || e.status === 403));

const openFunctions = (live: AppFunctionContract[]) =>
  live.filter((f) => f.callers.api && !(f as { requires_direct_user?: boolean }).requires_direct_user && OPEN_KINDS.has(f.kind) && FUNCTION_NAME.test(f.fn)).sort((a, b) => (a.fn < b.fn ? -1 : 1));

export interface Verified {
  problems: string[];
  /** Привязки, которые сверить не вышло, и отказ. */
  skipped: { name: string; error: CliError | ApiError }[];
  /** Функции приложений по имени привязки. */
  live: Map<string, AppFunctionContract[]>;
}

/** Что мешает вызвать функции привязки так, как они объявлены: закрыта, изменилась или требует новых прав. */
function bindingProblems(name: string, contract: AppContract, functions: BuiltFunctions, live: AppFunctionContract[]): string[] {
  const refresh = `Выполните npx pachca-app use ${name} и загрузите версию`;
  const open = new Map(openFunctions(live).map((f) => [f.fn, f]));
  const byBot = usedFunctions(functions, 'bot').get(name);
  return [...(usedFunctions(functions).get(name) ?? [])].sort().flatMap((fn) => {
    const now = open.get(fn);
    if (!now) return [`${name}: функции ${fn} нет среди открытых другим приложениям`];
    const was = contract.functions[fn];
    if (!was) return [`${name}: функции ${fn} нет в контракте. ${refresh}`];
    const changed = compatible(was, now);
    if (changed) return [`${name}: функция ${fn} изменилась: ${plainText(changed)}. ${refresh}`];
    return byBot?.has(fn) && now.scopes?.length
      ? [`${name}: ${fn} теперь работает от имени сотрудника, боту её не вызвать`] : [];
  });
}

/**
 * Сверяет контракты `apps/*.json`, которые нужны функциям приложения, с тем, что соседи открывают сейчас. Функций с `apps` нет:
 * в сеть не идёт и CLI Пачки не требует.
 */
export async function verifyContracts(io: Io, mode: string, functions: BuiltFunctions, api: () => Promise<Api>): Promise<Verified> {
  const out: Verified = { problems: [], skipped: [], live: new Map() };
  const { valid } = readContracts(io.cwd);
  const names = [...usedFunctions(functions).keys()].filter((n) => Object.hasOwn(valid, n)).sort();
  if (!names.length) return out;
  const failed = (name: string, e: unknown) => {
    if (!(e instanceof CliError || e instanceof ApiError)) throw e;
    out.skipped.push({ name, error: e });
  };
  let a: Api;
  try {
    a = await api();
  } catch (e) {
    for (const name of names) failed(name, e);
    return out;
  }
  const answers = await Promise.all(
    names.map((name) =>
      call<AppFunctionContract[]>(io, a, 'GET', appPath(contractId(valid[name]!, mode), '/contract'), undefined, { timeout: VERIFY_TIMEOUT, retry: false }).then(
        (live) => ({ name, live: live ?? [] }),
        (error: unknown) => ({ name, error }),
      ),
    ),
  );
  for (const r of answers) {
    if ('live' in r) {
      out.live.set(r.name, r.live);
      out.problems.push(...bindingProblems(r.name, valid[r.name]!, functions, r.live));
    } else if (missing(r.error)) {
      out.problems.push(`${r.name} (${contractId(valid[r.name]!, mode)}): приложения нет в этом пространстве или у него нет версии`);
    } else failed(r.name, r.error);
  }
  return out;
}

export const skippedText = ({ name, error }: Verified['skipped'][number]) =>
  `${name}: контракт не сверен, ${needsLogin(error) ? 'нужен вход владельца или администратора' : 'Пачка не ответила'}`;

/** `ship` без сверки не загружает: несовместимость это код 3, нет ответа код 8. */
export async function requireContracts(io: Io, a: Api, mode: string, functions: BuiltFunctions, log: (m: string) => void, same: string): Promise<Verified> {
  const r = await verifyContracts(io, mode, functions, async () => a);
  if (r.problems.length) {
    for (const p of r.problems) log(p);
    throw new CliError('Функции других приложений разошлись с контрактами: исправьте ошибки выше и повторите', EXIT.check, { problems: r.problems });
  }
  for (const s of r.skipped) {
    if (needsLogin(s.error)) throw s.error;
    throw new CliError(`${s.error.message}\n\n${skippedText(s)}. Повторите ту же команду: ${same}`, EXIT.network);
  }
  return r;
}

/** Привязки без id для этого режима: копия вызовет рабочее приложение соседа. */
export function modeWarnings(dir: string, mode: string, functions: BuiltFunctions): string[] {
  if (mode === 'production') return [];
  const { valid } = readContracts(dir);
  return [...usedFunctions(functions).keys()].sort().flatMap((name) => {
    const contract = Object.hasOwn(valid, name) ? valid[name] : undefined;
    if (!contract || Object.hasOwn(contract.modes ?? {}, mode)) return [];
    return [`копия вызовет рабочее приложение ${name}, id его копии записывает npx pachca-app use <id> --as ${name} --mode ${mode}`];
  });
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
const calledByBot = (functions: BuiltFunctions, live: Verified['live']) =>
  [...usedFunctions(functions, 'bot')].filter(([name, fns]) => fns.size && live.has(name)).sort(([x], [y]) => (x < y ? -1 : 1));

/** Какие функции стороны `bot` закрыты боту `bot` и какие команды их откроют, по строке на привязку. */
async function closedToBot(io: Io, a: Api, mode: string, bot: number, functions: BuiltFunctions, live: Verified['live']): Promise<string[]> {
  const { valid } = readContracts(io.cwd);
  const out: string[] = [];
  for (const [name, fns] of calledByBot(functions, live)) {
    const { closed, commands } = await botAccess(io, a, contractId(valid[name]!, mode), bot, live.get(name)!.filter((f) => fns.has(f.fn)));
    if (closed.length) out.push(`боту ${bot} не ${closed.length > 1 ? 'открыты' : 'открыта'} ${closed.join(', ')} (${name}), вызовы получат not_in_audience. Владелец или администратор выполняет:\n${commands.map((x) => `      ${x}`).join('\n')}`);
  }
  return out;
}

/** Предупреждения о доступе своего бота к функциям стороны `bot`: в `use`, до публикации приложения. */
export async function botWarnings(io: Io, a: Api, opts: { mode: string; app?: string }, functions: BuiltFunctions, live: Verified['live']): Promise<string[]> {
  if (!calledByBot(functions, live).length) return [];
  try {
    const bot = (await ownApp(io, a, opts))?.bot_id;
    if (!bot) return ['создайте приложение и откройте доступ боту: npx pachca-app use покажет команду'];
    return await closedToBot(io, a, opts.mode, bot, functions, live);
  } catch (e) {
    if (!(e instanceof CliError || e instanceof ApiError)) throw e;
    return [`доступ бота к функциям других приложений не проверен: ${e.message}`];
  }
}

/** Проверить обе аудитории бота до загрузки, включая первую публикацию. */
export async function requireBotAccess(io: Io, a: Api, opts: { mode: string; app?: string }, functions: BuiltFunctions, live: Verified['live'], log: (m: string) => void, same: string): Promise<boolean> {
  if (!calledByBot(functions, live).length) return true;
  let closed: string[];
  try {
    const app = await ownApp(io, a, opts);
    if (!app?.bot_id) throw new CliError('Не найден бот приложения. Создайте приложение перед публикацией.', EXIT.check);
    closed = await closedToBot(io, a, opts.mode, app.bot_id, functions, live);
  } catch (e) {
    if (!(e instanceof ApiError) || needsLogin(e)) throw e;
    throw new CliError(`${e.message}\n\nДоступ бота к функциям других приложений не проверен. Повторите ту же команду: ${same}`, EXIT.network);
  }
  if (!closed.length) return true;
  for (const p of closed) log(p);
  throw new CliError('Функции других приложений закрыты боту: откройте доступ командами выше и повторите', EXIT.refused, { problems: closed });
}

function save(dir: string, name: string, contract: AppContract): void {
  mkdirSync(join(dir, 'apps'), { recursive: true });
  const file = join(dir, 'apps', `${name}.json`);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(contract, null, 2)}\n`);
  renameSync(tmp, file);
}

const contractOf = (f: AppFunctionContract): ContractFunction => ({
  kind: f.kind,
  docs: plainText(f.docs),
  args: f.args ?? {},
  ...(f.kind === 'job' ? {} : { returns: f.returns ?? {} }),
  ...(f.scopes?.length ? { scopes: f.scopes } : {}),
});

/** Приложение `id` и функции, которые оно открывает другим приложениям. */
async function fetchApp(io: Io, a: Api, id: string): Promise<{ app: OtherApp; title: string; functions: AppFunctionContract[] }> {
  const app = await call<OtherApp>(io, a, 'GET', appPath(id)).catch((e: unknown) => {
    throw missing(e) ? new CliError(`${id}: приложения нет в этом пространстве`) : e;
  });
  const title = `«${plainText(app.name)}»`;
  const live = app.version
    ? await call<AppFunctionContract[]>(io, a, 'GET', appPath(id, '/contract')).catch((e: unknown) => {
        if (missing(e)) return [];
        throw e;
      })
    : [];
  const functions = openFunctions(live ?? []);
  if (!functions.length) throw new CliError(`У приложения ${title} нет функций, открытых другим приложениям: его автор добавляет callers: { api: true }`);
  return { app, title, functions };
}

/** Записывает привязку: `id` приложения или контракт заново. */
async function bind(io: Io, a: Api, mode: string, name: string, id: string, record: 'id' | 'contract'): Promise<void> {
  const c = colors(io);
  const { valid, broken } = readContracts(io.cwd);
  const before = Object.hasOwn(valid, name) ? valid[name] : undefined;
  if (Object.hasOwn(broken, name)) throw new CliError(`apps/${name}.json уже есть, и это не контракт приложения (${broken[name]}): удалите файл или возьмите другое имя`);
  if (modeOf(io.cwd, a.url, id) !== undefined) throw new CliError(`${id} это само приложение: его функции вызывают через calls, привязка не нужна`);
  const copy = mode !== 'production';
  if (copy && !before) throw new CliError(`Сначала привяжите рабочее приложение: npx pachca-app use <id> --as ${name}. Потом запишите id копии с --mode ${mode}`);
  const { app, title, functions } = await fetchApp(io, a, id);
  const fresh = Object.fromEntries(functions.map((f) => [f.fn, contractOf(f)]));
  // id копии не меняет контракт: типы остаются от рабочего приложения, пока контракт не обновили командой use <имя> --mode
  if (copy && record === 'id') save(io.cwd, name, { ...before!, modes: { ...before!.modes, [mode]: id } });
  else {
    save(io.cwd, name, {
      id: copy ? before!.id : id,
      name: plainText(app.name),
      version: app.version,
      // У другого приложения и копия другая
      ...(before?.modes && (copy || before.id === id) ? { modes: before.modes } : {}),
      functions: fresh,
    });
  }
  io.err(
    `  ${c.green('✔')} apps/${name}.json: приложение ${title}, версия ${app.version}, ` +
      `${plural(functions.length, 'функция, открытая', 'функции, открытые', 'функций, открытых')} другим приложениям${copy ? `, режим ${mode}` : ''}\n`,
  );
  const width = Math.max(...functions.map((f) => f.fn.length)) + 2;
  for (const f of functions) {
    io.err(`    ${f.fn.padEnd(width)}${f.scopes?.length ? `${f.kind.padEnd(9)}${c.dim(`нужно согласие сотрудника: ${plainText(f.scopes.join(', '))}`)}` : f.kind}\n`);
  }
  for (const [fn, was] of Object.entries(before?.functions ?? {})) {
    const now = Object.hasOwn(fresh, fn) ? fresh[fn] : undefined;
    const changed = now ? compatible(was, now) : 'больше не открыта другим приложениям';
    if (changed) warn(io, `${fn}: ${plainText(changed)}`);
  }
  // Сборка пишет переменную привязки в _generated/apps.ts: код импортирует её сразу после use
  const declared = await declarations(io.cwd, mode).catch((): BuiltFunctions => ({}));
  if (!before) io.err(`\n    В коде: import { ${name}App } from "../_generated/apps", вызов ctx.apps(${name}App).\n`);
  io.err(`\n    Сотрудник вызывает функцию, если ему открыто приложение ${title} и он входит в её аудитории.\n`);
  await botHint(io, a, mode, name, id, functions, declared);
}

/**
 * Доступ, который нужен боту. Команды только для функций, которые код объявил на стороне `bot`: лишний доступ открывать незачем.
 * Пока вызова в коде нет или код не собирается, подсказывает, как получить команды потом.
 */
async function botHint(io: Io, a: Api, mode: string, name: string, id: string, functions: AppFunctionContract[], declared: BuiltFunctions): Promise<void> {
  // Боту доступны только функции без прав сотрудника
  const open = functions.filter((f) => !f.scopes?.length);
  if (!open.length) return;
  if (!usedFunctions(declared).has(name)) {
    io.err('    Если функции будет вызывать бот вашего приложения, объявите их в apps и выполните npx pachca-app use: он покажет команды доступа.\n');
    return;
  }
  const byBot = usedFunctions(declared, 'bot').get(name);
  const forBot = open.filter((f) => byBot?.has(f.fn));
  if (!forBot.length) return;
  const bot = (await ownApp(io, a, { mode }))?.bot_id;
  if (!bot) {
    io.err('    Сначала создайте приложение и откройте доступ боту: npx pachca-app use покажет команду.\n');
    return;
  }
  const { commands } = await botAccess(io, a, id, bot, forBot);
  const names = forBot.map((f) => f.fn).join(', ');
  if (!commands.length) io.err(`    Боту вашего приложения (id ${bot}) функции открыты: ${names}.\n`);
  else {
    io.err(`    Боту вашего приложения (id ${bot}) нужен доступ отдельно, он вызывает ${names}. Владелец или администратор выполняет:\n`);
    for (const x of commands) io.err(`      ${x}\n`);
  }
}

/** Привязки папки: версии, расхождения с контрактами и доступ бота. Код выхода 3, если вызовы не пройдут. */
async function status(io: Io, a: Api, mode: string): Promise<number> {
  const c = colors(io);
  const { valid, broken } = readContracts(io.cwd);
  const names = Object.keys(valid);
  for (const [name, why] of Object.entries(broken)) warn(io, `apps/${name}.json: не контракт приложения (${why})`);
  if (!names.length) {
    io.err('  Других приложений нет, привязать: npx pachca-app use <id> --as <имя>\n');
    return 0;
  }
  const functions = await declarations(io.cwd, mode);
  for (const name of names) {
    const contract = valid[name]!;
    const id = contractId(contract, mode);
    const app = await call<OtherApp>(io, a, 'GET', appPath(id)).catch((e: unknown) => {
      if (missing(e)) return undefined;
      throw e;
    });
    const version = `версия ${contract.version ?? '?'}${app && app.version !== contract.version ? `, сейчас ${app.version}` : ''}`;
    io.out(`${name}\t${id}\t${plainText(app?.name ?? contract.name)}\t${app ? version : 'приложения нет'}\n`);
  }
  const r = await verifyContracts(io, mode, functions, async () => a);
  for (const s of r.skipped) warn(io, skippedText(s));
  for (const w of [...modeWarnings(io.cwd, mode, functions), ...(await botWarnings(io, a, { mode }, functions, r.live))]) warn(io, w);
  for (const p of r.problems) io.err(`  ${c.red('✖')} ${p}\n`);
  return r.problems.length ? EXIT.check : 0;
}

/**
 * `use <id> --as <имя>` привязывает приложение, `use <имя>` обновляет контракт, `use` показывает привязки. Из файлов, которые хранят в
 * git, пишет только `apps/<имя>.json`, доступ не меняет.
 */
export async function use(io: Io, auth: { profile?: string }, mode: string, what: string | undefined, as: string | undefined): Promise<number> {
  if (!existsSync(join(io.cwd, 'schema.ts'))) throw new CliError('В этой папке нет schema.ts: запустите use из папки приложения');
  if (as !== undefined) {
    if (!what || !APP_ID.test(what)) throw new CliError('use <id> --as <имя>: id приложения из его ссылки https://app.pachca.com/app/<id>, 12 строчных латинских букв и цифр', EXIT.usage);
    const bad = bindingProblem(as);
    if (bad) throw new CliError(`--as: ${bad}, под этим именем приложение импортирует код, например metabase`, EXIT.usage);
    await bind(io, await resolveApi(io, auth), mode, as, what, 'id');
    return 0;
  }
  if (what === undefined) return status(io, await resolveApi(io, auth), mode);
  const { valid } = readContracts(io.cwd);
  const contract = Object.hasOwn(valid, what) ? valid[what] : undefined;
  if (!contract) {
    throw new CliError(
      APP_ID.test(what) ? `Привязки ${what} нет. Если это id приложения, назовите привязку: npx pachca-app use ${what} --as <имя>` : `Привязки ${plainText(what)} нет: npx pachca-app use <id> --as <имя>`,
      EXIT.usage,
    );
  }
  await bind(io, await resolveApi(io, auth), mode, what, contractId(contract, mode), 'contract');
  return 0;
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
