import { BOT_NAME, type BuiltBot, type BuiltFunction } from '../app.js';
import { ApiError, apiUrl, call, NoScope, resolveApi, settingsUrl, type Api } from './api.js';
import { CliError, colors, confirm, EXIT, type Io } from './io.js';
import type { ShipBot, ShipReport } from './report.js';
import { appOf, target } from './state.js';
import { command, type Flags } from './text.js';

/**
 * Подключённый бот из `GET /apps/{id}/bots`. Поля как в ответе API, в snake_case: сгенерированный `AppConnectedBot` в camelCase.
 * `scopes` просит текущая версия, `granted_scopes` это права самого токена, те же, что вернул бы ему `GET /oauth/token/info`:
 * сам токен команде не виден, спросить его напрямую нечем.
 */
interface AppBot {
  name: string;
  scopes: string[];
  functions: string[];
  status: 'not_connected' | 'connected' | 'scopes_missing';
  bot: { id: number; name: string; suspended?: boolean } | null;
  granted_scopes: string[];
  missing_scopes: string[];
  last_used_at: string | null;
  last_function: string | null;
  last_method: string | null;
}

interface Target {
  mode: string;
  app?: string;
}

type Bots = Record<string, BuiltBot>;
type Functions = Record<string, Pick<BuiltFunction, 'pachca'>>;

const label = (id: number, name?: string) => (name ? `«${name}» (${id})` : String(id));

/** Команда с местом для id бота: сам id знает человек. Без `scopes` она спросит о правах, которые просит текущая версия. */
const connectCommand = (name: string, id: number | undefined, flags: Flags, scopes?: readonly string[]) =>
  command(`bot connect ${name} --bot ${id ?? '<id бота>'}${scopes ? ` --scopes ${[...scopes].sort().join(',')}` : ''}`, flags);

/** `bot list | connect | disconnect`. `false`: человек не подтвердил, ничего не изменилось. */
export async function bot(
  io: Io, a: Api, t: Target, sub: string | undefined, name: string | undefined, opts: { bot?: string; scopes?: string; force?: boolean } = {},
): Promise<boolean> {
  if (sub !== 'list' && sub !== 'connect' && sub !== 'disconnect') {
    throw new CliError('bot: list, connect ИМЯ --bot <id бота> или disconnect ИМЯ', EXIT.usage);
  }
  if (sub !== 'list' && !(name && BOT_NAME.test(name))) {
    throw new CliError('Имя бота: строчные латинские буквы, цифры и -, как в bot({ name }), например reporter', EXIT.usage);
  }
  if (sub === 'connect') return connect(io, a, t, name!, opts);
  const flags: Flags = { app: t.app, mode: t.mode, profile: a.profile };
  const app = appOf(io.cwd, a, t);
  if (sub === 'disconnect') return disconnect(io, a, app, name!, flags, opts);
  const rows = (await call<AppBot[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/bots`)) ?? [];
  for (const r of rows) {
    const link = r.status === 'connected' ? 'подключён' : r.status === 'scopes_missing' ? `не хватает прав ${r.missing_scopes.join(' ')}` : 'не подключён';
    const state = r.bot?.suspended ? `${link}, приостановлен` : link;
    // Бота, подключённого до загрузки, текущая версия ещё не объявляет: показываем права, которые ему дали
    const scopes = r.scopes.length ? r.scopes : r.granted_scopes;
    const last = [r.last_used_at, r.last_function, r.last_method].filter(Boolean).join(' ') || '-';
    io.out(`${r.name}\t${state}\t${r.bot ? `${r.bot.name} (${r.bot.id})` : '-'}\t${scopes.join(' ')}\t${last}\n`);
  }
  if (!rows.length) io.err('  У приложения нет подключённых ботов\n');
  for (const r of rows) {
    if (r.bot?.suspended) io.err(`  ${paused(r.name)}\n`);
    else if (r.status !== 'connected') io.err(`  Подключить ${r.name}: ${connectCommand(r.name, r.bot?.id, flags)}\n`);
  }
  return true;
}

/** Ответ потерян: токен мог смениться, повтор той же команды приводит связь в порядок. */
const again = (command: string) => (e: unknown): never => {
  if (e instanceof ApiError && e.lost) throw new CliError(`${e.message}\n\nПовторите ту же команду, повтор безопасен: ${command}`, EXIT.network);
  throw e;
};

async function connect(io: Io, a: Api, t: Target, name: string, opts: { bot?: string; scopes?: string }): Promise<boolean> {
  if (!opts.bot || !/^[1-9]\d*$/.test(opts.bot)) {
    throw new CliError(`Укажите id бота: ${command(`bot connect ${name} --bot 1234`)}. Свои боты и их id: pachca bots list`, EXIT.usage);
  }
  const given = opts.scopes === undefined ? undefined : [...new Set(opts.scopes.split(',').map((s) => s.trim()).filter(Boolean))].sort();
  if (given && !given.length) throw new CliError('--scopes: права через запятую, например chats:read,messages:create', EXIT.usage);
  const c = colors(io);
  const id = Number(opts.bot);
  const flags: Flags = { app: t.app, mode: t.mode, profile: a.profile };
  const app = `/apps/${encodeURIComponent(appOf(io.cwd, a, t))}`;
  const [rows, info] = await Promise.all([call<AppBot[]>(io, a, 'GET', `${app}/bots`), call<{ name: string }>(io, a, 'GET', app)]);
  const row = (rows ?? []).find((r) => r.name === name);
  // Права из --scopes человек уже подтвердил, и текущая версия может их ещё не просить: бота подключают до её загрузки
  const scopes = given ?? [...(row?.scopes ?? [])].sort();
  if (!scopes.length) {
    const known = (rows ?? []).filter((r) => r.scopes.length).map((r) => r.name).join(', ');
    throw new CliError(
      `Бота ${name} нет в текущей версии приложения${known ? `, в ней объявлены: ${known}` : ''}. ` +
        `Чтобы подключить его до загрузки, назовите права из bot({ name: "${name}", scopes: […] }): ` +
        command(`bot connect ${name} --bot ${id} --scopes <права через запятую>`, flags),
    );
  }
  // Имя бота только для человека: метод может быть закрыт этому входу, подключению это не мешает
  const title = await call<{ name?: string }>(io, a, 'GET', `/bots/${id}`, undefined, { timeout: LOOKUP_TIMEOUT }).then((b) => b?.name, () => undefined);
  io.err(`  Приложение «${info.name}» сможет действовать от имени бота ${label(id, title)}:\n${scopes.map((s) => `    ${s}\n`).join('')}`);
  if (row?.bot && row.bot.id !== id) io.err(`  Сейчас подключён бот ${label(row.bot.id, row.bot.name)}: приложение перестанет действовать от его имени\n`);
  const approved = command(`bot connect ${name} --bot ${id} --scopes ${scopes.join(',')}`, flags);
  if (!given && !(await confirm(io, '  Подключить? [y/N] '))) {
    io.err(`\n  ${c.cyan('!')} Ничего не изменено. Покажите бота и права человеку и после его согласия выполните: ${c.bold(approved)}\n`);
    return false;
  }
  await call(io, a, 'PUT', `${app}/bots/${name}`, { bot_id: id, scopes }).catch(again(approved));
  io.err(`  Бот ${name} подключён. Токен хранит платформа, в коде его нет\n`);
  return true;
}

/** Связь перед отключением: `none` приложение никого под этим именем не подключало, `other` подключён не этот бот, `hidden` этому входу не видно. */
type Connection = { bot: { id: number; name?: string }; scopes: string[]; functions: string[] } | 'none' | 'other' | 'hidden';

const hidden = (e: unknown): undefined => {
  if (e instanceof ApiError ? e.status === 403 : e instanceof NoScope) return undefined;
  throw e;
};

/** Список приложения закрыт тому, кто управляет только ботом: ему о связи говорит сам бот, поэтому нужен его id. */
async function connection(io: Io, a: Api, app: string, name: string, botId?: number): Promise<Connection> {
  const rows = await call<AppBot[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/bots`).catch(hidden);
  if (rows) {
    const row = rows.find((r) => r.name === name);
    if (!row?.bot) return 'none';
    return botId && row.bot.id !== botId ? 'other' : { bot: row.bot, scopes: row.granted_scopes, functions: row.functions };
  }
  if (!botId) return 'hidden';
  const own = await call<{ name: string; connected_apps?: { app_id: string; name: string; scopes: string[]; functions: string[] }[] }>(io, a, 'GET', `/bots/${botId}`).catch(hidden);
  if (!own?.connected_apps) return 'hidden';
  const link = own.connected_apps.find((l) => l.app_id === app && l.name === name);
  return link ? { bot: { id: botId, name: own.name }, scopes: link.scopes, functions: link.functions } : 'other';
}

/** Отключение сразу ломает функции, поэтому до него показывает, какие, и ждёт согласия: в терминале ответом, без терминала флагом `--force`. */
async function disconnect(io: Io, a: Api, app: string, name: string, flags: Flags, opts: { bot?: string; force?: boolean }): Promise<boolean> {
  if (opts.bot !== undefined && !/^[1-9]\d*$/.test(opts.bot)) throw new CliError('--bot: id бота числом, например --bot 1234', EXIT.usage);
  const c = colors(io);
  const link = await connection(io, a, app, name, opts.bot ? Number(opts.bot) : undefined);
  if (link === 'other') {
    io.err(`  Бот ${opts.bot} под именем ${name} к приложению ${app} не подключён, отключать нечего\n`);
    return true;
  }
  const approved = command(`bot disconnect ${name}${opts.bot ? ` --bot ${opts.bot}` : ''}`, { ...flags, force: true });
  if (link !== 'none') {
    if (link !== 'hidden') {
      const used = link.functions.length ? `Перестанут работать функции: ${link.functions.join(', ')}` : 'Функции текущей версии от его имени не работают';
      io.err(
        `  Приложение перестанет действовать от имени бота ${label(link.bot.id, link.bot.name)}:\n` +
          `${link.scopes.map((s) => `    ${s}\n`).join('')}  ${used}\n`,
      );
    } else {
      const ask = opts.bot ? 'этому входу не видно' : `покажет ${command(`bot disconnect ${name} --bot <id бота>`, flags)}`;
      io.err(`  Приложение перестанет действовать от имени бота ${name}. Какие функции перестанут работать, ${ask}\n`);
    }
    if (!opts.force && !(await confirm(io, '  Отключить? [y/N] '))) {
      io.err(`\n  ${c.cyan('!')} Ничего не изменено. Покажите это человеку и после его согласия выполните: ${c.bold(approved)}\n`);
      return false;
    }
  }
  // Запрос уходит, и когда бот уже отключён: повтор стирает токен, если прошлый раз сделал это не до конца
  await call(io, a, 'DELETE', `/apps/${encodeURIComponent(app)}/bots/${name}`).catch(again(approved));
  io.err(`  Бот ${name} отключён, выданный приложению токен отозван. Остальные токены бота работают\n`);
  return true;
}

const LOOKUP_TIMEOUT = 5;

/** Функции, которые берут бота (со скоупами `scopes`, если заданы), и чем они ответят. */
function answers(functions: Functions, name: string, code: string, scopes?: readonly string[]): string {
  const used = Object.entries(functions)
    .filter(([, f]) => f.pachca?.as?.[name]?.some((s) => !scopes || scopes.includes(s)))
    .map(([fn]) => fn);
  if (!used.length) return '';
  return `: ${used.length === 1 ? `функция ${used[0]} ответит` : `функции ${used.join(', ')} ответят`} ${code}`;
}

/** Приостановленного бота заново не подключить: сначала его возвращают в Пачке. */
const paused = (name: string, functions?: Functions): string =>
  `Бот ${name} приостановлен${functions ? answers(functions, name, '403 access_denied') : ', API отвечает на его запросы 403 access_denied'}. Верните его в Пачке или подключите другого`;

/** Приостановленные боты папки. Связь у них цела, поэтому загрузке это не мешает. */
function suspended(io: Io, bots: Bots, functions: Functions, rows: AppBot[]): string[] {
  const out = rows.filter((r) => r.bot?.suspended && bots[r.name]).map((r) => paused(r.name, functions));
  for (const text of out) io.err(`  ${colors(io).cyan('!')} ${text}\n`);
  return out;
}

/** Права для команды подключения: сборки и текущей версии вместе. Без вторых её функции перестали бы работать ещё до загрузки новой. */
const asked = (scopes: readonly string[], row: AppBot | undefined): string[] => [...new Set([...scopes, ...(row?.scopes ?? [])])];

/** Боты сборки, которым чего-то не хватает для работы, и команды, которые это исправят. Пусто: у всех всё есть. */
function lacking(io: Io, bots: Bots, functions: Functions, rows: AppBot[], flags: Flags, settings: string | undefined): ShipBot[] {
  const c = colors(io);
  const out: ShipBot[] = [];
  for (const [name, { scopes }] of Object.entries(bots)) {
    const row = rows.find((r) => r.name === name);
    const connected = row && row.status !== 'not_connected';
    const missing = scopes.filter((s) => !connected || !row.granted_scopes.includes(s));
    if (!missing.length) continue;
    const fixed = connectCommand(name, row?.bot?.id, flags, asked(scopes, row));
    out.push({ name, bot: row?.bot ?? null, missing, command: fixed });
    const what = connected
      ? `Боту ${name} не хватает прав ${missing.join(', ')}${answers(functions, name, 'bot_scope_missing', missing)}`
      : `Бот ${name} не подключён${answers(functions, name, 'bot_not_connected')}`;
    const fix = connected ? 'Заново подключает' : 'Подключает';
    // В настройках бота подключают с правами текущей версии: о боте и правах новой сборки там ещё не знают
    const tab = !settings || !row
      ? ''
      : scopes.every((s) => row.scopes.includes(s))
        ? `    или в настройках приложения, вкладка «Боты»: ${settings}\n`
        : `    Кто подключён сейчас, видно в настройках приложения, вкладка «Боты»: ${settings}\n`;
    io.err(`  ${c.cyan('!')} ${what}\n    ${fix} владелец или администратор, которому можно менять этого бота: ${fixed}\n${tab}`);
  }
  return out;
}

/** Подключённые боты папки, у которых всё есть, и права токена, которых не просит ни папка, ни текущая версия. */
function working(io: Io, bots: Bots, rows: AppBot[], flags: Flags): void {
  const c = colors(io);
  for (const [name, { scopes }] of Object.entries(bots)) {
    const row = rows.find((r) => r.name === name);
    if (!row?.bot || row.status === 'not_connected') continue;
    const who = label(row.bot.id, row.bot.name);
    if (!row.bot.suspended && scopes.every((s) => row.granted_scopes.includes(s))) io.err(`  ${c.green('✔')} Бот ${name}: подключён ${who}, прав хватает\n`);
    const all = asked(scopes, row);
    const extra = row.granted_scopes.filter((s) => !all.includes(s));
    if (extra.length) io.err(`  ${c.cyan('!')} У бота ${name} есть права, которых приложение не просит: ${extra.join(', ')}\n    Убрать их: ${connectCommand(name, row.bot.id, flags, all)}\n`);
  }
}

const unchecked = (io: Io, e: unknown, flags: Flags): string => {
  const text =
    `Связи подключённых ботов не проверены (${e instanceof ApiError ? e.text : String((e as Error)?.message ?? e).split('\n')[0]}). ` +
    `Посмотреть их: ${command('bot list', flags)}`;
  io.err(`  ${colors(io).cyan('!')} ${text}\n`);
  return text;
};

/** До загрузки: `false`, если ботам сборки не хватает прав, загружать её нельзя. Не удалось узнать, тоже нельзя: ошибка запроса идёт наверх. */
export async function botsBeforeShip(
  io: Io, a: Api, app: string, flags: Flags, bots: Bots | undefined, functions: Functions, ship: string, report: ShipReport,
): Promise<boolean> {
  if (!bots || !Object.keys(bots).length) return true;
  const rows = (await call<AppBot[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/bots`)) ?? [];
  report.warnings.push(...suspended(io, bots, functions, rows));
  const missing = lacking(io, bots, functions, rows, flags, settingsUrl(a, app));
  if (!missing.length) return true;
  Object.assign(report, { status: 'consent_required', bots: missing, command: ship } satisfies Partial<ShipReport>);
  io.err(
    `\n  ${colors(io).cyan('!')} Ничего не загружено. Покажите человеку, каким ботам и какие права нужны, и после его согласия выполните ` +
      `команды выше, затем загрузите: ${colors(io).bold(ship)}\n`,
  );
  return false;
}

/** После первой загрузки: до неё подключать ботов было не к чему. Версия уже текущая, поэтому сбой этого запроса загрузку не роняет. */
export async function botsAfterShip(
  io: Io, a: Api, app: string, flags: Flags, bots: Bots | undefined, functions: Functions, report: ShipReport,
): Promise<void> {
  if (!bots || !Object.keys(bots).length) return;
  try {
    const rows = await call<AppBot[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/bots`, undefined, { timeout: LOOKUP_TIMEOUT });
    const missing = lacking(io, bots, functions, rows ?? [], flags, settingsUrl(a, app));
    if (missing.length) report.bots = missing;
  } catch (e) {
    report.warnings.push(unchecked(io, e, flags));
  }
}

/** После `check`: связи ботов папки у её приложения, объявленные права рядом с теми, что есть у токена. Проверка работает и без сети: нет приложения или входа, молчим. Вход есть, но права читать приложения у него нет, говорим. */
export async function botsAfterCheck(io: Io, auth: { profile?: string }, t: Target, bots: Bots | undefined, functions: Functions | undefined): Promise<void> {
  if (!bots || !functions || !Object.keys(bots).length) return;
  const flags: Flags = { app: t.app, mode: t.mode, profile: auth.profile };
  try {
    const { id, pending } = target(io.cwd, apiUrl(io), t);
    if (!id || pending) return;
    const a = await resolveApi(io, auth);
    const rows = await call<AppBot[]>(io, a, 'GET', `/apps/${encodeURIComponent(id)}/bots`, undefined, { timeout: LOOKUP_TIMEOUT });
    working(io, bots, rows ?? [], flags);
    suspended(io, bots, functions, rows ?? []);
    lacking(io, bots, functions, rows ?? [], flags, settingsUrl(a, id));
  } catch (e) {
    if (!(e instanceof CliError) || e instanceof NoScope) unchecked(io, e, flags);
  }
}
