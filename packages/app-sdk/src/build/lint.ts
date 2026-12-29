// Линтер `check`: объявления только литералами, к `ctx` только статический доступ, предупреждение об объявленном, но
// не использованном. Цель меньше ошибок, а не безопасность: права применяет платформа по `app.json`.

import { readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import ops from '../generated/ops.json' with { type: 'json' };
import { handlersOf, stepPlace, type BuiltApp, type BuiltConnector, type BuiltFunction } from '../app.js';
import { ADDRESSINGS } from '../events.js';
import { DEFAULT_LIMITS, type Limits } from '../limits.js';
import { Places, type Problem } from '../problems.js';
import { bare, chain, children, isLiteral, keyName, walk, type Node } from './ast.js';
import { checkCall, constsOf, known } from './known.js';
import { handlerFlow, type Flow } from './transitions.js';

const BUILDERS = new Set(['query', 'mutation', 'action', 'job', 'webhook', 'pachcaEvent', 'widget']);
/** Поля объявления, которые сборка читает из кода: только литералы. */
const LITERAL_FIELDS = new Set(['type', 'docs', 'callers', 'db', 'files', 'pachca', 'signature', 'allow', 'id']);
const DB_READ = new Set(['query', 'get']);
const DB_WRITE = new Set(['insert', 'patch', 'delete']);
const FILES_WRITE = new Set(['generateUploadUrl', 'delete']);
const scopeOf: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ops as Record<string, { scope: string }>).map(([k, v]) => [k, v.scope]));
const FILE_SCOPES: Readonly<Record<string, string>> = { uploadFile: 'uploads:write', saveFile: 'files:read' };
/** Скоуп метода Пачки по пути после стороны: `messages.createMessage` или `uploadFile`. */
const methodScope = ([section = '', method]: readonly string[]): string | undefined => FILE_SCOPES[section] ?? (method ? scopeOf[`${section}.${method}`] : undefined);

/** Прежние имена из импортов сервера и чем они заменены. */
const REPLACED: Readonly<Record<string, string>> = {
  AppError: 'ожидаемый отказ возвращают: return err({ code, message, status }), err из @pachca/app-sdk/server. Вспомогательная функция тоже возвращает Result, а вызывающий передаёт отказ дальше',
  internalQuery: 'пишите query без callers',
  internalMutation: 'пишите mutation без callers, а для запуска по времени внутренний job с type: "mutation"',
  internalAction: 'пишите внутренний job с type: "action" и без callers: его запускает ctx.schedules.create или ctx.job.call',
};
const REPLACED_FROM = /^@pachca\/app-sdk\/server$|(^|\/)_generated\/server(\.\w+)?$/;

/** Что функция использует из `ctx`, как видно из кода её обработчика. */
export interface Usage {
  /** Где `ctx` передан туда, чей тип `Ctx<…>` из кода не прочитать: использование видно не целиком, предупреждений о лишнем нет. */
  escaped?: string;
  /** Хелперы, которым передан `ctx`: использованными считаются права из их типа `Ctx<…>`. */
  helpers: { name: string; index: number; from?: string; at: string }[];
  read: Set<string>;
  write: Set<string>;
  /** Права методов Пачки и место, где метод вызван. */
  scopes: { bot: Map<string, string>; user: Map<string, string> };
  /** То же у ботов других приложений, `ctx.pachca.as(quizBot)`: имя бота из `bot({ name })`, право, место. */
  connected: Map<string, Map<string, string>>;
  /** Методы `ctx.pachca.as(…)`, пока имя бота не найдено в файле, где он объявлен. */
  connectedCalls: { bot: string; from?: string; scope: string; at: string }[];
  /** Функции других приложений: `имя:сторона:модуль.функция`. */
  apps: Set<string>;
  calls: Set<string>;
  /** Функции кнопок и опросов виджета (`api.модуль.функция` в блоках): их вызывает человек, а не сам виджет. */
  buttons: Set<string>;
  schedules: { list: boolean; user: Set<string>; bot: Set<string> };
  /** Хосты адресов `ctx.fetch`; `null`, если хотя бы один адрес не виден из кода. */
  hosts: Set<string> | null;
  /** Хосты адресов литералом в `ctx.job.call(http.fetch, …)` и место вызова: тип адреса там строка, и сверяет их `missingHosts`. */
  jobHosts: Map<string, string>;
  files: 'none' | 'read' | 'write';
}

export interface LintResult {
  problems: string[];
  warnings: string[];
  usage: Map<string, Usage>;
  /** Файл и строка объявлений, их полей и элементов списков. */
  places: Places;
  /** Переходы заданий и их шагов. */
  flows: Map<string, Flow>;
  /** Вызовы `ctx.schedules` и `ctx.job`, где время или аргументы вычислит код: их проверит платформа. */
  dynamic: string[];
}

let parser: ((file: string, code: string, o: { lang: 'ts' }) => { program: Node; errors: unknown[] }) | undefined;
async function loadParser() {
  parser ??= ((await import('vite')) as unknown as { parseSync: typeof parser }).parseSync;
  const parse = parser!;
  return (rel: string, code: string) => parse(rel, code, { lang: rel.endsWith('x') ? ('tsx' as 'ts') : 'ts' });
}

/** Хост из адреса литералом или шаблоном с постоянным началом `https://host/`. */
function urlHost(raw: Node | undefined): string | null {
  const n = bare(raw);
  const text = n?.type === 'Literal' && typeof n.value === 'string' ? n.value : n?.type === 'TemplateLiteral' ? n.quasis[0].value.cooked : null;
  if (typeof text !== 'string') return null;
  const m = /^https:\/\/([^/?#$]+)([/?#]|$)/i.exec(text);
  if (!m) return null;
  // `https://api.example.com${path}`: хост может продолжиться выражением
  if (n!.type === 'TemplateLiteral' && n!.expressions.length && m[2] === '') return null;
  return m[1]!.toLowerCase();
}

const newUsage = (): Usage => ({
  helpers: [], read: new Set(), write: new Set(), scopes: { bot: new Map(), user: new Map() }, connected: new Map(), connectedCalls: [], apps: new Set(),
  calls: new Set(), buttons: new Set(), schedules: { list: false, user: new Set(), bot: new Set() }, hosts: new Set(), jobHosts: new Map(), files: 'none',
});
/** Запомнить право или хост и первое место, где он понадобился. */
const need = (places: Map<string, string>, name: string, at: string) => void (places.has(name) || places.set(name, at));
const needConnected = (u: Usage, bot: string, scope: string, at: string) => {
  if (!u.connected.has(bot)) u.connected.set(bot, new Map());
  need(u.connected.get(bot)!, scope, at);
};

/** Права хелпера из типа его параметра `Ctx<{ … }>`. `hosts: null`: есть подключение, его хост по типу не узнать. */
interface HelperRights {
  read: string[];
  write: string[];
  bot: string[];
  user: string[];
  connected: [string, string[]][];
  apps: string[];
  calls: string[];
  schedules: { list: boolean; user: string[]; bot: string[] };
  hosts: string[] | null;
  files: Usage['files'];
}

/** Объект-тип литералами (`{ db: { read: ["notes"] } }`): поля по именам. */
const typeFields = (t: Node | undefined): Map<string, Node> =>
  new Map(
    (t?.type === 'TSTypeLiteral' ? (t.members as Node[]) : []).flatMap((m) => {
      const key = m.type === 'TSPropertySignature' ? keyName(m) : undefined;
      return key && m.typeAnnotation ? [[key, m.typeAnnotation.typeAnnotation as Node]] : [];
    })
  );

/** Значения кортежа типов (`["notes", "tags"]`) или `null`, если какое-то из них не прочитать. */
function typeItems(t: Node | undefined, item: (e: Node) => string | null): string[] | null {
  if (!t) return [];
  if (t.type !== 'TSTupleType') return null;
  const out = (t.elementTypes as Node[]).map(item);
  return out.every((x) => x !== null) ? (out as string[]) : null;
}
const typeString = (e: Node): string | null => (e.type === 'TSLiteralType' && typeof e.literal.value === 'string' ? (e.literal.value as string) : null);
const typeStrings = (t: Node | undefined) => typeItems(t, typeString);

/** Путь из `typeof internal.notes.get`. */
function typeofPath(e: Node): string[] {
  const path: string[] = [];
  let n: Node | undefined = e.type === 'TSTypeQuery' ? (e.exprName as Node) : undefined;
  for (; n?.type === 'TSQualifiedName'; n = n.left as Node) path.unshift(n.right.name);
  return n?.type === 'Identifier' ? [n.name, ...path] : [];
}
/** Функции приложения из типа: `[typeof internal.notes.get, "tags.list"]`. */
const typeRefs = (t: Node | undefined) =>
  typeItems(t, (e) => {
    const path = typeofPath(e);
    return path.length === 3 ? `${path[1]}.${path[2]}` : typeString(e);
  });

/** Функции других приложений из типа `{ user: [typeof metabaseApp.sales.byRegion] }` как `имя:сторона:функция`. */
function typeApps(t: Node | undefined, appVars: ReadonlyMap<string, string>): string[] | null {
  const out: string[] = [];
  for (const [side, list] of typeFields(t)) {
    const fns = typeItems(list, (e) => {
      const [variable = '', module, fn] = typeofPath(e);
      const app = appVars.get(variable);
      return app !== undefined && fn ? `${app}:${side}:${module}.${fn}` : null;
    });
    if (!fns) return null;
    out.push(...fns);
  }
  return out;
}

/** Права из типа `Ctx<{ … }>` или его имени в этом же файле; `null`: тип другой или его не прочитать. */
function ctxRights(t: Node | undefined, aliases: ReadonlyMap<string, Node>, appVars: ReadonlyMap<string, string>): HelperRights | null {
  if (t?.type !== 'TSTypeReference' || t.typeName.type !== 'Identifier') return null;
  if (t.typeName.name !== 'Ctx') {
    const own = aliases.get(t.typeName.name);
    return own && own !== t ? ctxRights(own, new Map([...aliases].filter(([k]) => k !== t.typeName.name)), appVars) : null;
  }
  const arg = (t.typeArguments ?? t.typeParameters)?.params?.[0] as Node | undefined;
  if (arg?.type !== 'TSTypeLiteral') return null;
  const fields = typeFields(arg);
  const [db, pachca, schedules] = ['db', 'pachca', 'schedules'].map((k) => typeFields(fields.get(k))) as [Map<string, Node>, Map<string, Node>, Map<string, Node>];
  const [read, write, bot, user] = [db.get('read'), db.get('write'), pachca.get('bot'), pachca.get('user')].map(typeStrings);
  const [calls, userJobs, botJobs] = [fields.get('calls'), schedules.get('user'), schedules.get('bot')].map(typeRefs);
  const connected = [...typeFields(pachca.get('as'))].map(([name, list]) => [name, typeStrings(list)] as const);
  const apps = typeApps(fields.get('apps'), appVars);
  if (!read || !write || !bot || !user || !calls || !userJobs || !botJobs || !apps || connected.some(([, list]) => !list)) return null;
  const files = fields.get('files');
  return {
    read, write, bot, user, apps, calls,
    connected: connected as [string, string[]][],
    schedules: { list: schedules.has('list'), user: userJobs, bot: botJobs },
    hosts: typeStrings(fields.get('fetch')),
    files: !files ? 'none' : files.type === 'TSLiteralType' && files.literal.value === 'read' ? 'read' : 'write',
  };
}

/** Подключение или аудитория из импорта: проверяется по файлу, откуда импорт, когда прочитаны все файлы. */
interface Imported {
  at: string;
  local: string;
  imported: string;
  /** Файл без расширения относительно корня приложения. */
  from: string;
  kind: 'connection' | 'audience';
}

interface FileLint {
  problems: string[];
  warnings: string[];
  usage: Map<string, Usage>;
  /** Подключения с коннекторами и аудитории, объявленные в файле (`const x = connection(…)`). */
  declared: { connection: Set<string>; audience: Set<string> };
  imported: Imported[];
  /** Боты других приложений (`const quizBot = bot({ name: "quiz", … })`): переменная и имя. */
  bots: Map<string, string>;
  /** Функции файла: права каждого параметра `Ctx<…>` (`null`, если это не он). */
  helpers: Map<string, (HelperRights | null)[]>;
  /** Виджеты файла. */
  widgets: Usage[];
  /** Ссылки `api.модуль.функция` вне объявлений: из них хелперы собирают кнопки виджетов. */
  refs: Set<string>;
  places: Places;
  flows: Map<string, Flow>;
  dynamic: string[];
}

const GENERATED_SERVER = /(^|\/)_generated\/server(\.\w+)?$/;
const GENERATED_API = /(^|\/)_generated\/api(\.\w+)?$/;
const APP_BINDINGS = /^apps(\.[tj]s)?$/;

/** Как объявление из `@pachca/app-sdk/server` называется в текстах: `подключение api.example.com`, `crons.nightly`. */
const EXPORT_PLACES: Readonly<Record<string, (name: string, fields: ReadonlyMap<string, unknown>) => string>> = {
  connection: (_, fields) => `подключение ${String(fields.get('host'))}`,
  connector: (_, fields) => `коннектор ${String(fields.get('name'))}`,
  audience: (name) => `аудитория ${name}`,
  bot: (_, fields) => `bots.${String(fields.get('name'))}`,
  cron: (name) => `crons.${name}`,
  app: (name) => `apps.${name.replace(/App$/, '')}`,
};

function lintFile(rel: string, program: Node, code: string, limits: Limits): FileLint {
  const problems: string[] = [];
  const warnings: string[] = [];
  const usage = new Map<string, Usage>();
  const places = new Places();
  const flows = new Map<string, Flow>();
  const dynamic: string[] = [];
  const consts = constsOf(program);
  const lineOf = (n: Node) => code.slice(0, n.start).split('\n').length;
  const at = (n: Node) => `${rel}:${lineOf(n)}`;

  const builders = new Map<string, string>();
  const connectionFns = new Set<string>();
  const connectionVars = new Set<string>();
  const connectorFns = new Set<string>();
  const connectorVars = new Set<string>();
  const audienceFns = new Set<string>();
  const audienceVars = new Set<string>();
  const errFns = new Set<string>();
  const botFns = new Set<string>();
  const botVars = new Map<string, string>();
  /** Имена из своих модулей: подключением или аудиторией их признаёт файл, откуда импорт. */
  const importedVars = new Map<string, { imported: string; from: string }>();
  const imported: Imported[] = [];
  const apiVars = new Set<string>();
  /** `api` и `internal`: ими называют функции в `calls` и `schedules`. */
  const refVars = new Set<string>();
  /** Другие приложения из `apps.ts`: имя в файле и имя привязки. */
  const appVars = new Map<string, string>();
  /** Имя экспорта, если оно не то же, что у переменной: `export { build as buildReport }`. */
  const exportedAs = new Map<string, string>();
  /** Остальные объявления из `@pachca/app-sdk/server`: имя в файле и что это. */
  const declarers = new Map<string, string>();
  for (const s of program.body as Node[]) {
    if (s.type === 'ExportNamedDeclaration' && !s.source)
      for (const sp of s.specifiers as Node[]) if (sp.local.type === 'Identifier') exportedAs.set(sp.local.name, sp.exported.name ?? sp.exported.value);
    // Строители только из _generated/server: реэкспорт прячет от сборки, какое объявление чьё
    if ((s.type === 'ExportNamedDeclaration' || s.type === 'ExportAllDeclaration') && s.source && GENERATED_SERVER.test(String(s.source.value)))
      problems.push(`${at(s)}: не реэкспортируйте _generated/server: строители импортируйте в каждом модуле прямо оттуда, так сборка читает объявления`);
    if (s.type !== 'ImportDeclaration') continue;
    const from = String(s.source.value);
    const server = GENERATED_SERVER.test(from);
    for (const sp of s.specifiers as Node[]) {
      if (sp.type === 'ImportNamespaceSpecifier' && server)
        problems.push(`${at(sp)}: строители импортируйте по имени (import { query } from "…/_generated/server") и вызывайте query({…}) прямо: так сборка читает объявление`);
      if (sp.type !== 'ImportSpecifier') continue;
      const imported = sp.imported.name ?? sp.imported.value;
      if (REPLACED_FROM.test(from) && Object.hasOwn(REPLACED, imported)) problems.push(`${at(sp)}: ${imported} больше нет: ${REPLACED[imported]}`);
      if (['@pachca/app-sdk','@pachca/app-sdk/server'].includes(from) && imported === 'err') errFns.add(sp.local.name);
      if (GENERATED_API.test(from) && imported === 'api') apiVars.add(sp.local.name);
      if (GENERATED_API.test(from)) refVars.add(sp.local.name);
      if (from.startsWith('.') && APP_BINDINGS.test(join(dirname(rel), from)) && imported.endsWith('App')) appVars.set(sp.local.name, imported.slice(0, -3));
      if (from === '@pachca/app-sdk/server' && Object.hasOwn(EXPORT_PLACES, imported)) declarers.set(sp.local.name, imported);
      if (server && BUILDERS.has(imported)) builders.set(sp.local.name, imported);
      else if (from === '@pachca/app-sdk/server' && imported === 'connection') connectionFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'connector') connectorFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'audience') audienceFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'bot') botFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'createFunctions')
        problems.push(`${at(sp)}: createFunctions вызывает только _generated/server: строители импортируйте оттуда, иначе сборка не прочитает объявления`);
      // Импорт из своего модуля может быть подключением, коннектором или аудиторией: это проверяется по файлу, откуда импорт
      else if (from.startsWith('.') && !/(^|\/)_generated\//.test(from)) importedVars.set(sp.local.name, { imported, from: normalize(join(dirname(rel), from)).replace(/\.(c|m)?tsx?$/, '').replace(/\.js$/, '') });
    }
  }
  const module = rel.startsWith('server/') && !rel.slice(7).includes('/') ? basename(rel, '.ts') : null;
  /** Имя это подключение (или коннектор) либо аудитория: объявлено в файле или импортировано (тогда проверка по файлу импорта). */
  const fromCode = (x: Node, kind: 'connection' | 'audience') => {
    if (kind === 'connection' ? connectionVars.has(x.name) || connectorVars.has(x.name) : audienceVars.has(x.name)) return true;
    const imp = importedVars.get(x.name);
    if (!imp) return false;
    imported.push({ at: at(x), local: x.name, kind, ...imp });
    return true;
  };

  const roots: { param: Node; body: Node; usage: Usage }[] = [];
  const widgets: Usage[] = [];
  const refs = new Set<string>();
  const declarations = new Set<Node>();
  const collectRefs = (n: Node, into: Set<string>) => {
    if (declarations.has(n)) return;
    const ref = n.type === 'MemberExpression' ? chain(n) : null;
    if (ref?.length === 3 && apiVars.has(ref[0]!)) into.add(`${ref[1]}.${ref[2]}`);
    for (const c of children(n)) collectRefs(c, into);
  };

  /** Список в объявлении, где каждый элемент подходит под `item`. */
  const isListOf = (raw: Node | null | undefined, item: (x: Node) => boolean) => {
    const list = bare(raw);
    return list?.type === 'ArrayExpression' && list.elements.every((e: Node | null) => !!e && item(bare(e)!));
  };
  const isFunctionRef = (x: Node) => {
    const ref = chain(x);
    return (x.type === 'Literal' && typeof x.value === 'string') || (ref?.length === 3 && refVars.has(ref[0]!));
  };
  const isAppRef = (x: Node) => {
    const ref = chain(x);
    return ref?.length === 3 && appVars.has(ref[0]!);
  };
  /** Объект объявления, где каждое поле подходит под `field`. */
  const isRecordOf = (raw: Node | null | undefined, field: (key: string | undefined, value: Node) => boolean) => {
    const o = bare(raw);
    return o?.type === 'ObjectExpression' && o.properties.every((p: Node) => p.type === 'Property' && field(keyName(p), p.value));
  };
  /** Поля, где кроме литералов бывают ссылки: что в них пишут. */
  const references: Record<string, { ok: (value: Node) => boolean; hint: string }> = {
    calls: { ok: (value) => isListOf(value, isFunctionRef), hint: 'calls это список функций приложения ссылками из _generated/api: calls: [internal.модуль.функция]' },
    apps: {
      ok: (value) => isRecordOf(value, (_, list) => isListOf(list, isAppRef)),
      hint: 'apps это функции других приложений ссылками из apps.ts: apps: { user: [metabaseApp.модуль.функция] } или { bot: […] }',
    },
    schedules: {
      ok: (value) => isRecordOf(value, (key, x) => (key === 'user' || key === 'bot' ? isListOf(x, isFunctionRef) : isLiteral(x))),
      hint: 'schedules это { list: true }, { user: [internal.модуль.задание] } и { bot: […] }, прямо в объявлении',
    },
  };

  /** Как элемент списка называется в `app.json`: строка, `модуль.функция` или имя аудитории. */
  const itemName = (x: Node | null | undefined): string | undefined => {
    if (x?.type === 'Literal') return String(x.value);
    if (x?.type === 'Identifier') return importedVars.get(x.name)?.imported ?? x.name;
    const ref = x && chain(x);
    return ref?.length === 3 ? `${ref[1]}.${ref[2]}` : undefined;
  };
  /** Запомнить места полей объявления `name` и элементов в их списках. */
  const placeFields = (name: string, o: Node, prefix = '') => {
    for (const p of o.properties as Node[]) {
      const key = p.type === 'Property' ? keyName(p) : undefined;
      if (key === undefined) continue;
      const field = prefix + key;
      places.add({ at: name, field }, at(p));
      if (field === 'args' || field === 'returns' || field === 'steps' || field === 'body') continue;
      const value = bare(p.value);
      if (value?.type === 'ObjectExpression') placeFields(name, value, `${field}.`);
      for (const e of (value?.type === 'ArrayExpression' ? value.elements : []) as (Node | null)[]) {
        const x = bare(e);
        const item = itemName(x);
        if (!x || item === undefined) continue;
        // Функции других приложений в `app.json` лежат по приложениям: apps.metabase.user
        const app = prefix === 'apps.' && x.type === 'MemberExpression' ? appVars.get(chain(x)?.[0] ?? '') : undefined;
        const holder = app === undefined ? field : `apps.${app}.${key}`;
        places.add({ at: name, field: holder }, at(x));
        places.add({ at: name, field: holder, item }, at(x));
      }
    }
  };

  /** Объявление функции `name` или шага задания: поля, права и обработчик. */
  const readDeclaration = (def: Node, kind: string, name: string | undefined, place: Node) => {
    const u = newUsage();
    if (name) {
      usage.set(name, u);
      places.add({ at: name }, at(place));
      placeFields(name, def);
    }
    if (kind === 'widget') widgets.push(u);
    for (const p of def.properties as Node[]) {
      if (p.type !== 'Property') {
        problems.push(`${at(p)}: в объявлении ${kind} не бывает ...spread: все поля пишутся явно`);
        continue;
      }
      const key = keyName(p);
      if (key === undefined) {
        problems.push(`${at(p)}: имя поля объявления пишется как есть, не вычисляется`);
        continue;
      }
      if (LITERAL_FIELDS.has(key) && !isLiteral(p.value))
        problems.push(`${at(p)}: ${key} только литералом: сборка читает объявление из кода как есть, значение из переменной она не покажет и не применит`);
      const refs = Object.hasOwn(references, key) ? references[key] : undefined;
      if (refs && !refs.ok(p.value)) problems.push(`${at(p)}: ${refs.hint}`);
      if (key === 'fetch' && !isListOf(p.value, (x) => (x.type === 'Literal' && typeof x.value === 'string') || (x.type === 'Identifier' && fromCode(x, 'connection'))))
        problems.push(`${at(p)}: fetch это список хостов литералами, подключений (connection) и коннекторов (connector), объявленных в server/`);
      if (key === 'audiences' && !isListOf(p.value, (x) => x.type === 'Identifier' && fromCode(x, 'audience')))
        problems.push(`${at(p)}: audiences это список аудиторий (audience), объявленных в server/, по имени: audiences: [planners]`);
      if (key === 'steps') {
        const steps = bare(p.value);
        if (steps?.type !== 'ObjectExpression') problems.push(`${at(p)}: steps пишется объектом прямо в объявлении: steps: { save: { docs, type, args, handler } }`);
        for (const s of (steps?.type === 'ObjectExpression' ? steps.properties : []) as Node[]) {
          const step = s.type === 'Property' ? keyName(s) : undefined;
          const body = s.type === 'Property' ? bare(s.value) : undefined;
          if (step === undefined || body?.type !== 'ObjectExpression') problems.push(`${at(s)}: шаг задания пишется объектом прямо в steps: save: { docs, type, args, handler }`);
          else readDeclaration(body, kind, name && stepPlace(name, step), s);
        }
      }
      if (key === 'handler') {
        const fn = bare(p.value);
        if (fn?.type !== 'ArrowFunctionExpression' && fn?.type !== 'FunctionExpression') {
          problems.push(`${at(p)}: handler пишется функцией прямо в объявлении`);
          continue;
        }
        if (kind === 'widget') collectRefs(fn.body, u.buttons);
        const param = fn.params[0];
        if (kind === 'job' && name) flows.set(name, handlerFlow(fn, { ctx: param?.type === 'Identifier' ? param.name : undefined, at, consts, apps: appVars }));
        if (param && param.type !== 'Identifier') problems.push(`${at(param)}: ctx берите целиком (handler: async (ctx, args) => …), без деструктуризации`);
        else if (param) roots.push({ param, body: fn.body, usage: u });
      }
    }
  };

  walk(program, (n, parent) => {
    // Строитель только вызывается: псевдоним или передача значением прячут объявление от сборки
    if (n.type === 'Identifier' && builders.has(n.name) && parent && parent.type !== 'ImportSpecifier' && !(parent.type === 'CallExpression' && parent.callee === n)) {
      const member = parent.type === 'MemberExpression' && parent.property === n && !parent.computed;
      const key = parent.type === 'Property' && parent.key === n && !parent.shorthand;
      if (!member && !key && parent.type !== 'TSTypeQuery')
        problems.push(`${at(n)}: вызывайте ${builders.get(n.name)}({…}) прямо: строитель не берут значением (псевдоним, аргумент), иначе сборка не прочитает объявление`);
    }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') {
      const init = bare(n.init);
      if (init?.type === 'CallExpression' && init.callee.type === 'Identifier' && connectionFns.has(init.callee.name)) connectionVars.add(n.id.name);
      if (init?.type === 'CallExpression' && init.callee.type === 'Identifier' && connectorFns.has(init.callee.name)) connectorVars.add(n.id.name);
      if (init?.type === 'CallExpression' && init.callee.type === 'Identifier' && audienceFns.has(init.callee.name)) audienceVars.add(n.id.name);
      if (init?.type === 'CallExpression' && init.callee.type === 'Identifier' && botFns.has(init.callee.name)) {
        const o = bare(init.arguments[0]);
        const value = o?.type === 'ObjectExpression' ? bare(o.properties.find((p: Node) => p.type === 'Property' && keyName(p) === 'name')?.value) : undefined;
        if (typeof value?.value === 'string') botVars.set(n.id.name, value.value);
      }
      const declarer = init?.type === 'CallExpression' && init.callee.type === 'Identifier' ? declarers.get(init.callee.name) : undefined;
      const fields = declarer ? bare(init!.arguments[0]) : undefined;
      if (declarer && fields?.type === 'ObjectExpression') {
        const own = exportedAs.get(n.id.name) ?? n.id.name;
        const literals = new Map((fields.properties as Node[]).flatMap((p) => (p.type === 'Property' ? [[keyName(p) ?? '', bare(p.value)?.value] as const] : [])));
        const title = EXPORT_PLACES[declarer]!(own, literals);
        places.add({ at: title }, at(n));
        placeFields(title, fields);
        if (module) places.add({ at: `${module}.${own}` }, at(n));
      }
    }
    if (n.type === 'ThrowStatement' && thrownCode(n.argument))
      warnings.push(`${at(n)}: отказ с code брошен через throw: сотрудник увидит общий сбой. Верните его: return err({ code, message })`);
    const scheduler = n.type === 'CallExpression' ? chain(n.callee)?.slice(-2) : undefined;
    if (scheduler?.[0] === 'scheduler' && ['runAt', 'runAfter', 'cancel'].includes(scheduler[1]!))
      problems.push(`${at(n)}: ctx.scheduler больше нет: ${scheduler[1] === 'cancel' ? 'отменяйте через ctx.schedules.cancel(id), от имени сотрудника доступны только его личные расписания' : `пишите ctx.schedules.create({ name, as: "bot", ${scheduler[1] === 'runAt' ? 'at' : 'delay'}, handler: internal.модуль.задание, args }), задание объявите в schedules. Следующую часть уже идущего задания запускает return ctx.job.next(…)`}`);
    if (n.type !== 'CallExpression' || n.callee.type !== 'Identifier') return;
    if (errFns.has(n.callee.name)) {
      const input = bare(n.arguments[0]);
      const code = input?.type === 'ObjectExpression' ? known(input.properties.find((p: Node) => p.type === 'Property' && keyName(p) === 'code')?.value, consts)?.value : undefined;
      if (typeof code === 'string' && code.startsWith('platform_')) problems.push(`${at(n)}: префикс platform_ зарезервирован для отказов платформы`);
    }
    if (connectionFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: connection({...}) только литералами: сборка читает подключение из кода как есть`);
      return;
    }
    if (connectorFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: connector({...}) только литералами: сборка читает коннектор из кода как есть`);
      return;
    }
    if (botFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: bot({...}) только литералами: сборка читает бота и его права из кода как есть`);
      return;
    }
    if (audienceFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: audience({ name, docs }) только литералом: название и описание аудитории видит админ, сборка читает его из кода как есть`);
      if (parent?.type !== 'VariableDeclarator' || parent.id.type !== 'Identifier')
        problems.push(`${at(n)}: аудиторию объявляйте экспортом модуля server/: export const planners = audience({ name: "Планировщики", docs: "…" }), имя экспорта это имя аудитории`);
      return;
    }
    const kind = builders.get(n.callee.name);
    if (!kind) return;
    const def = bare(n.arguments[0]);
    if (def?.type !== 'ObjectExpression') {
      const event = kind === 'pachcaEvent' && def?.type === 'Literal' ? `: тип события пишут в match, pachcaEvent({ docs, match: { event: ${JSON.stringify(def.value)}${def.value === 'message.new' ? `, addressing: ${JSON.stringify(ADDRESSINGS).replaceAll(',', ', ')}` : ''} }, handler })` : '';
      problems.push(`${at(n)}: объявление ${kind}({...}) пишется объектом прямо в вызове${event || ': сборка и отчёт читают его из кода'}`);
      return;
    }
    declarations.add(n);
    const decl = parent?.type === 'VariableDeclarator' ? parent : null;
    readDeclaration(def, kind, module && decl?.id.type === 'Identifier' ? `${module}.${exportedAs.get(decl.id.name) ?? decl.id.name}` : undefined, n);
  });

  collectRefs(program, refs);

  // Хелперы: параметр с типом Ctx<…> проверяется как ctx функции
  walk(program, (n) => {
    if (n.type !== 'FunctionDeclaration' && n.type !== 'ArrowFunctionExpression' && n.type !== 'FunctionExpression') return;
    for (const param of n.params as Node[]) {
      const t = param.typeAnnotation?.typeAnnotation;
      if (param.type === 'Identifier' && t?.type === 'TSTypeReference' && t.typeName.type === 'Identifier' && t.typeName.name === 'Ctx')
        roots.push({ param, body: n.body, usage: newUsage() });
    }
  });

  const aliases = new Map<string, Node>();
  const helpers: FileLint['helpers'] = new Map();
  walk(program, (n) => {
    if (n.type === 'TSTypeAliasDeclaration') aliases.set(n.id.name, n.typeAnnotation);
  });
  walk(program, (n) => {
    const fn = n.type === 'FunctionDeclaration' ? n : n.type === 'VariableDeclarator' ? bare(n.init) : null;
    if (!fn || n.id?.type !== 'Identifier' || !['FunctionDeclaration', 'ArrowFunctionExpression', 'FunctionExpression'].includes(fn.type)) return;
    helpers.set(n.id.name, (fn.params as Node[]).map((p) => ctxRights(p.typeAnnotation?.typeAnnotation, aliases, appVars)));
  });

  for (const { param, body, usage: u } of roots) {
    const name = param.name as string;
    walk(body, (n, parent) => {
      if (n.type !== 'Identifier' || n.name !== name || !parent) return;
      if (parent.type === 'MemberExpression' && parent.property === n && !parent.computed) return;
      if ((parent.type === 'Property' && parent.key === n && !parent.shorthand) || parent.type === 'TSTypeReference') return;
      if (parent.type === 'CallExpression' && parent.arguments.includes(n)) {
        const callee = bare(parent.callee);
        if (callee?.type !== 'Identifier') u.escaped ??= at(n);
        else {
          const imp = importedVars.get(callee.name);
          u.helpers.push({ name: imp?.imported ?? callee.name, index: parent.arguments.indexOf(n), from: imp?.from, at: at(n) });
        }
        return;
      }
      if (parent.type !== 'MemberExpression' || parent.object !== n) {
        problems.push(`${at(n)}: ${name} используйте как ${name}.db, ${name}.pachca и т. д. или передавайте хелперу целиком: так видно, к чему функция обращается`);
        return;
      }
      // Подняться по цепочке ctx.a.b.c
      let top: Node = parent;
      let up = parentOf(body, top);
      while (up && up.type === 'MemberExpression' && up.object === top) {
        top = up;
        up = parentOf(body, top);
      }
      const path = chain(top);
      if (!path) {
        problems.push(`${at(top)}: вычисляемый доступ к ${name} (${code.slice(top.start, top.end)}): пишите метод как есть, чтобы права были видны из кода`);
        return;
      }
      const call = up?.type === 'CallExpression' && up.callee === top ? up : null;
      if (path[1] === 'apps') {
        const used = path.length === 2 && call ? appCall(body, call, appVars) : null;
        if (used) u.apps.add(used);
        else problems.push(`${at(top)}: ${name}.apps вызывайте одним выражением до функции, приложение это переменная из apps.ts: ${name}.apps(metabaseApp).user.модуль.функция(…): так видно, какую функцию вызывает код`);
        return;
      }
      if (path[1] === 'pachca' && path[2] === 'as') {
        const bot = call ? bare(call.arguments[0]) : undefined;
        const after = path.length === 3 && call && bot?.type === 'Identifier' ? pathAfter(body, call) : null;
        const fileCall = after && ['uploadFile', 'saveFile'].includes(after.path[0]!) && isJobTarget(body, after.top, after.up);
        const scope = after && (after.called || fileCall) ? methodScope(after.path) : undefined;
        if (fileCall) u.files = after.path[0] === 'saveFile' || u.files === 'write' ? 'write' : 'read';
        if (!after?.called && !fileCall) problems.push(`${at(top)}: ${name}.pachca.as вызывайте одним выражением до метода: ${name}.pachca.as(quizBot).messages.createMessage(…): так видно, какие права нужны боту`);
        else if (scope) {
          const imp = importedVars.get(bot!.name);
          u.connectedCalls.push({ bot: imp?.imported ?? bot!.name, from: imp?.from, scope, at: at(call!) });
        }
        return;
      }
      // Части ctx только вызываются как есть: значение ctx.db или ctx.pachca.bot.messages можно увести в any и звать что угодно
      const isField = path[1] === 'actor' || path[1] === 'app' || (path[1] === 'job' && path.length > 2 && path[2] !== 'next' && path[2] !== 'call');
      const fileCall = path[1] === 'pachca' && ['uploadFile', 'saveFile'].includes(path[3]!) && isJobTarget(body, top, up);
      if (!call && !isField && !fileCall) {
        problems.push(`${at(top)}: ${code.slice(top.start, top.end)} вызывайте методом как есть (${name}.db.query("…"), ${name}.pachca.bot.messages.createMessage(…)), не берите значением`);
        return;
      }
      record(path.slice(1), call, u, at(call ?? top), (msg) => problems.push(`${at(call ?? top)}: ${msg}`));
      const timed = path[1] === 'schedules' ? path[2] === 'create' || path[2] === 'update' : path[1] === 'job';
      if (!call || !timed) return;
      const values = checkCall(path[2]!, call.arguments, consts, limits);
      for (const problem of values.problems) problems.push(`${at(call)}: ${path.join('.')}: ${problem}`);
      if (values.dynamic) dynamic.push(at(call));
    });
  }
  return { problems, warnings, usage, declared: { connection: new Set([...connectionVars, ...connectorVars]), audience: audienceVars }, imported, bots: botVars, helpers, widgets, refs, places, flows, dynamic };
}

/** `throw { code }` или `throw Object.assign(new Error(…), { code })`: так бросали ожидаемый отказ. */
function thrownCode(raw: Node | null | undefined): boolean {
  const n = bare(raw);
  if (n?.type === 'CallExpression' && chain(n.callee)?.join('.') === 'Object.assign') return n.arguments.some(thrownCode);
  return n?.type === 'ObjectExpression' && n.properties.some((p: Node) => p.type === 'Property' && keyName(p) === 'code');
}

/** Родитель узла внутри `root` (линтер не хранит родителей, а дерево у функции небольшое). */
function parentOf(root: Node, target: Node): Node | null {
  let found: Node | null = null;
  walk(root, (n, p) => {
    if (n === target) found = p;
  });
  return found;
}

/** Что стоит после вызова `call`: `['user', 'sales', 'byRegion']` у `ctx.apps(metabaseApp).user.sales.byRegion`, вызвано ли оно и кому передано. */
function pathAfter(root: Node, call: Node): { path: string[]; called: boolean; top: Node; up: Node | null } {
  const path: string[] = [];
  let top = call;
  let up = parentOf(root, top);
  while (up && up.type === 'MemberExpression' && up.object === top && !up.computed && up.property.type === 'Identifier') {
    path.push(up.property.name);
    top = up;
    up = parentOf(root, top);
  }
  return { path, called: up?.type === 'CallExpression' && up.callee === top, top, up };
}

/** Функция из `ctx.apps(metabaseApp).user.модуль.функция(…)` или из `ctx.job.call(…)` как `имя:сторона:модуль.функция`, `null`, если она записана иначе. */
function appCall(root: Node, call: Node, appVars: ReadonlyMap<string, string>): string | null {
  const arg = bare(call.arguments[0]);
  const app = arg?.type === 'Identifier' ? appVars.get(arg.name) : undefined;
  if (app === undefined) return null;
  const { path, called, top, up } = pathAfter(root, call);
  if (path.length !== 3 || (path[0] !== 'user' && path[0] !== 'bot') || !(called || isJobTarget(root, top, up))) return null;
  return `${app}:${path[0]}:${path[1]}.${path[2]}`;
}

/** Первый аргумент `ctx.job.call(…)`, в том числе выбор из двух заданий. */
function isJobTarget(root: Node, n: Node, up: Node | null): boolean {
  while (up?.type === 'ConditionalExpression' || up?.type === 'ParenthesizedExpression') [n, up] = [up, parentOf(root, up)];
  return up?.type === 'CallExpression' && up.arguments[0] === n && chain(up.callee)?.slice(-2).join('.') === 'job.call';
}

/** Имена функций в ссылке: `internal.модуль.функция`, имя строкой или выбор из них (`a ? internal.m.f : internal.m.g`). */
function refNames(n: Node | null | undefined): string[] | null {
  if (!n) return null;
  if (n.type === 'ConditionalExpression') return both(refNames(bare(n.consequent)), refNames(bare(n.alternate)));
  if (n.type === 'Literal') return typeof n.value === 'string' ? [n.value] : null;
  const ref = chain(n);
  return ref && ref.length === 3 ? [`${ref[1]}.${ref[2]}`] : null;
}
const both = (a: string[] | null, b: string[] | null) => (a && b ? [...a, ...b] : null);

/** Свои задания в `ctx.job.call(…)`. Задания других приложений считает `appCall`. */
function jobNames(n: Node | null | undefined): string[] | null {
  if (n?.type === 'ConditionalExpression') return both(jobNames(bare(n.consequent)), jobNames(bare(n.alternate)));
  if ((n && chain(n)?.join('.') === 'http.fetch') || (n?.type === 'MemberExpression' && ['uploadFile', 'saveFile'].includes(n.property.name))) return [];
  let root = n;
  while (root?.type === 'MemberExpression') root = bare(root.object);
  if (root?.type === 'CallExpression' && chain(root.callee)?.[1] === 'apps') return [];
  return refNames(n);
}

function record(path: string[], call: Node | null, u: Usage, at: string, problem: (m: string) => void) {
  const [head, a] = path;
  const arg = (i: number) => (call ? bare(call.arguments[i]) : undefined);
  if (head === 'db' && a && call) {
    const t = arg(0);
    if (t?.type !== 'Literal' || typeof t.value !== 'string') return problem(`таблица в ctx.db.${a} только строкой: ctx.db.${a}("notes", …)`);
    if (DB_READ.has(a)) u.read.add(t.value);
    if (DB_WRITE.has(a)) u.write.add(t.value);
  } else if ((head === 'runQuery' || head === 'runMutation') && call) {
    const names = refNames(arg(0));
    if (!names) return problem(`ссылка в ctx.${head} только как есть: ctx.${head}(internal.модуль.функция, …)`);
    for (const n of names) u.calls.add(n);
  } else if (head === 'schedules' && (a === 'create' || a === 'update') && call) {
    const input = arg(a === 'update' ? 1 : 0);
    const field = (key: string) => (input?.type === 'ObjectExpression' ? bare(input.properties.find((p: Node) => p.type === 'Property' && keyName(p) === key)?.value) : null);
    const names = refNames(field('handler'));
    const side: unknown = field('as')?.value;
    if (!names || (side !== 'bot' && side !== 'user')) return problem(`в ctx.schedules.${a} пишите объект целиком: handler ссылкой internal.модуль.задание и as: "user" или "bot"`);
    for (const n of names) u.schedules[side].add(n);
  } else if (head === 'schedules' && (a === 'list' || a === 'get')) {
    u.schedules.list = true;
  } else if (head === 'job' && a === 'call' && call) {
    const target = arg(0);
    if (target && chain(target)?.join('.') === 'http.fetch') {
      const input = arg(1);
      const url = input?.type === 'ObjectExpression' ? input.properties.find((p: Node) => p.type === 'Property' && keyName(p) === 'url')?.value : undefined;
      const host = urlHost(url);
      if (host === null) u.hosts = null;
      else {
        u.hosts?.add(host);
        need(u.jobHosts, host, at);
      }
    }
    const names = jobNames(arg(0));
    if (!names) return problem('задание в ctx.job.call только как есть: ctx.job.call(internal.модуль.задание, …) или ctx.job.call(ctx.apps(analystApp).user.модуль.задание, …)');
    for (const n of names) u.calls.add(n);
  } else if (head === 'fetch' && call) {
    const host = urlHost(arg(0) as Node);
    if (host === null) u.hosts = null;
    else u.hosts?.add(host);
  } else if (head === 'files' && a) {
    u.files = FILES_WRITE.has(a) || u.files === 'write' ? 'write' : 'read';
  } else if (head === 'pachca' && (a === 'bot' || a === 'user')) {
    const scope = methodScope(path.slice(2));
    if (scope) need(u.scopes[a], scope, at);
    // Файл приложения: saveFile его пишет, uploadFile читает по uuid
    if (path[2] === 'saveFile') u.files = 'write';
    else if (path[2] === 'uploadFile' && u.files === 'none') u.files = 'read';
  }
}

/** Проверки исходников сервера: собственные файлы из графа сборки, без `node_modules` и `_generated`. */
export async function lintSources(dir: string, inputs: string[], limits: Limits = DEFAULT_LIMITS): Promise<LintResult> {
  const parse = await loadParser();
  const problems: string[] = [];
  const warnings: string[] = [];
  const usage = new Map<string, Usage>();
  const places = new Places();
  const flows = new Map<string, Flow>();
  const dynamic: string[] = [];
  const declared = new Map<string, FileLint['declared']>();
  const imported: Imported[] = [];
  const helpers = new Map<string, FileLint['helpers']>();
  const bots = new Map<string, FileLint['bots']>();
  const fileOf = new Map<Usage, string>();
  const widgets: Usage[] = [];
  const refs = new Set<string>();
  for (const rel of inputs) {
    if (!/\.(c|m)?tsx?$/.test(rel) || /(^|\/)node_modules\/|^_generated\//.test(rel) || rel.startsWith('..') || rel.startsWith('/')) continue;
    const code = readFileSync(join(dir, rel), 'utf8');
    const { program } = parse(rel, code);
    const r = lintFile(rel, program, code, limits);
    problems.push(...r.problems);
    warnings.push(...r.warnings);
    const file = rel.replace(/\.(c|m)?tsx?$/, '');
    for (const [k, v] of r.usage) {
      usage.set(k, v);
      fileOf.set(v, file);
    }
    declared.set(file, r.declared);
    helpers.set(file, r.helpers);
    bots.set(file, r.bots);
    imported.push(...r.imported);
    widgets.push(...r.widgets);
    for (const ref of r.refs) refs.add(ref);
    places.merge(r.places);
    for (const [at, flow] of r.flows) flows.set(at, flow);
    dynamic.push(...r.dynamic);
  }
  for (const u of widgets) for (const ref of refs) u.buttons.add(ref);
  // Права хелперов: из их типа Ctx<…>, когда прочитаны все файлы. Тип не прочитать: использование функции видно не целиком
  for (const u of usage.values()) {
    /** Что объявлено в файле, откуда взято имя. */
    const fileWith = <T>(files: ReadonlyMap<string, T>, from: string | undefined) => (from === undefined ? files.get(fileOf.get(u)!) : (files.get(from) ?? files.get(`${from}/index`)));
    for (const c of u.connectedCalls) {
      const name = fileWith(bots, c.from)?.get(c.bot);
      if (name === undefined) problems.push(`${c.at}: ${c.bot} не бот: в ctx.pachca.as передают экспорт bot({ name, scopes }), объявленный в server/`);
      else needConnected(u, name, c.scope, c.at);
    }
    for (const h of u.helpers) {
      const rights = fileWith(helpers, h.from)?.get(h.name)?.[h.index];
      if (!rights) {
        u.escaped ??= h.at;
        continue;
      }
      for (const t of rights.read) u.read.add(t);
      for (const t of rights.write) u.write.add(t);
      for (const s of rights.bot) need(u.scopes.bot, s, h.at);
      for (const s of rights.user) need(u.scopes.user, s, h.at);
      for (const [name, scopes] of rights.connected) for (const s of scopes) needConnected(u, name, s, h.at);
      for (const a of rights.apps) u.apps.add(a);
      for (const c of rights.calls) u.calls.add(c);
      u.schedules.list ||= rights.schedules.list;
      for (const side of ['user', 'bot'] as const) for (const job of rights.schedules[side]) u.schedules[side].add(job);
      if (rights.hosts === null) u.hosts = null;
      else for (const x of rights.hosts) u.hosts?.add(x);
      if (rights.files === 'write' || u.files === 'none') u.files = rights.files;
    }
  }
  // Импортированное имя в fetch и audiences должно быть connection() или audience() того файла, откуда импорт
  for (const i of imported) {
    const file = declared.get(i.from) ?? declared.get(`${i.from}/index`);
    if (file?.[i.kind].has(i.imported)) continue;
    problems.push(
      i.kind === 'connection'
        ? `${i.at}: ${i.local} не подключение: в fetch только хосты литералами, connection({...}) и connector({...}), объявленные в server/`
        : `${i.at}: ${i.local} не аудитория: в audiences только audience({...}), объявленные в server/`
    );
  }
  return { problems, warnings, usage, places, flows, dynamic };
}

/** Проверки исходников, которые не собрались: импорт прежнего имени роняет сборку, а чем оно заменено, знает линтер. Код с ошибкой синтаксиса не разбирает. */
export async function lintUnbundled(dir: string, files: string[], limits?: Limits): Promise<string[]> {
  const parse = await loadParser();
  if (files.some((rel) => parse(rel, readFileSync(join(dir, rel), 'utf8')).errors.length)) return [];
  return (await lintSources(dir, files, limits)).problems;
}

/** Методы Пачки без права в объявлении: место вызова и готовая строка объявления. */
export function missingScopes(usage: ReadonlyMap<string, Usage>, functions: Readonly<Record<string, BuiltFunction>>): string[] {
  const out: string[] = [];
  for (const h of Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f))) {
    const u = usage.get(h.at);
    if (!u) continue;
    const check = (used: ReadonlyMap<string, string>, declared: readonly string[] | undefined, who: string, wrap: (list: string) => string) => {
      const missing = [...used].filter(([scope]) => !declared?.includes(scope));
      const list = JSON.stringify([...(declared ?? []), ...missing.map(([scope]) => scope)]).replaceAll('","', '", "');
      for (const [scope, at] of missing) out.push(`${at}: ${h.at}: ${who} не хватает права ${scope}, объявите pachca: { ${wrap(list)} }`);
    };
    check(u.scopes.bot, h.pachca?.bot, 'боту приложения', (list) => `bot: ${list}`);
    // Профиль сотрудника доступен с любым его правом
    check(new Map([...u.scopes.user].filter(([scope]) => scope !== 'profile:read' || !h.pachca?.user?.length)), h.pachca?.user, 'вызову от имени сотрудника', (list) => `user: ${list}`);
    for (const [name, used] of u.connected) check(used, h.pachca?.as?.[name], `боту ${name}`, (list) => `as: { ${name}: ${list} }`);
  }
  return out;
}

/** Адрес `http.fetch` на хост, которого нет в объявлении: задание с ним всегда падает. */
export function missingHosts(usage: ReadonlyMap<string, Usage>, functions: Readonly<Record<string, BuiltFunction>>): string[] {
  return Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f)).flatMap((h) =>
    [...(usage.get(h.at)?.jobHosts ?? [])].filter(([host]) => !h.fetch?.includes(host)).map(([host, at]) => `${at}: ${h.at}: хоста ${host} нет в fetch, добавьте его в объявление: fetch: ["${host}"]`)
  );
}

/** Объявленное, но не использованное: метод Пачки, функция другого приложения, таблица, подключение, коннектор, бот, функция из `calls` и `schedules`, файлы. */
export function usageWarnings(
  usage: ReadonlyMap<string, Usage>,
  functions: Readonly<Record<string, BuiltFunction>>,
  connectors: Readonly<Record<string, BuiltConnector>> = {},
  bots: NonNullable<BuiltApp['bots']> = {}
): Problem[] {
  const out: Problem[] = [];
  const owner = new Map(Object.entries(connectors).flatMap(([name, c]) => c.hosts.map((h) => [h, name] as const)));
  const handlers = Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f));
  for (const f of handlers) {
    const fn = f.at;
    const u = usage.get(fn);
    if (!u || u.escaped) continue;
    const warn = (text: string, field: string, item?: string) => void out.push({ place: { at: fn, field, item }, text: [`${fn}: ${text}`] });
    const unused = (field: string, list: readonly string[] | undefined, used: { has(x: string): boolean }) => {
      for (const x of list ?? []) if (!used.has(x)) warn(`${field} ${x} объявлено, но не используется: уберите из объявления`, field, x);
    };
    unused('db.read', f.db?.read?.filter((t) => !(f.db?.write ?? []).includes(t)), u.read);
    unused('db.write', f.db?.write?.filter((t) => !u.read.has(t)), new Set([...u.write]));
    for (const t of f.db?.write ?? []) if (!u.write.has(t) && u.read.has(t)) warn(`${t} только читается: перенесите в db.read`, 'db.write', t);
    unused('pachca.bot', f.pachca?.bot, u.scopes.bot);
    unused('pachca.user', f.pachca?.user?.filter((s) => s !== 'profile:read' || u.scopes.user.size === 0), u.scopes.user);
    for (const [name, scopes] of Object.entries(f.pachca?.as ?? {})) unused(`pachca.as.${name}`, scopes, u.connected.get(name) ?? new Map());
    for (const [app, sides] of Object.entries(f.apps ?? {})) {
      for (const side of ['user', 'bot'] as const) unused(`apps.${app}.${side}`, sides[side], { has: (fn) => u.apps.has(`${app}:${side}:${fn}`) });
    }
    if (f.schedules?.list && !u.schedules.list) warn('schedules.list объявлено, но не используется: уберите из объявления', 'schedules.list');
    for (const side of ['user', 'bot'] as const) unused(`schedules.${side}`, f.schedules?.[side], u.schedules[side]);
    unused('calls', f.calls, new Set([...u.calls, ...u.buttons]));
    if (u.hosts) {
      // Коннектор берут целиком: один из его хостов достаточно, чтобы запись `fetch: [sentry]` была нужна
      const byConnector = new Map<string, string[]>();
      for (const h of f.fetch ?? []) {
        const name = owner.get(h);
        if (name !== undefined) byConnector.set(name, [...(byConnector.get(name) ?? []), h]);
      }
      unused('fetch', f.fetch?.filter((h) => !owner.has(h)), u.hosts);
      for (const [name, hosts] of byConnector) {
        if (!hosts.some((h) => u.hosts!.has(h))) warn(`fetch: коннектор ${name} объявлен, но его хосты не используются: уберите из объявления`, 'fetch');
      }
    }
    if (f.files && u.files === 'none') warn('files объявлено, но не используется: уберите из объявления', 'files');
    if (f.files === 'write' && u.files === 'read') warn('файлы только читаются: files: "read"', 'files');
  }
  for (const [name, { scopes }] of Object.entries(bots)) {
    const needed = handlers.flatMap((f) => f.pachca?.as?.[name] ?? []);
    const place = { at: `bots.${name}`, field: 'scopes' };
    if (!needed.length) out.push({ place: { at: place.at }, text: [`бот ${name} не нужен ни одной функции: уберите bot({ name: "${name}" }) или объявите его в pachca: { as: { ${name}: […] } }`] });
    else for (const scope of scopes) if (!needed.includes(scope)) out.push({ place: { ...place, item: scope }, text: [`бот ${name}: право ${scope} не нужно ни одной функции: уберите его из scopes`] });
  }
  return out;
}
