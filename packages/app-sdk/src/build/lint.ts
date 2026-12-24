// Линтер `check`: объявления только литералами, к `ctx` только статический доступ, предупреждение об объявленном, но
// не использованном. Цель меньше ошибок, а не безопасность: права применяет платформа по `app.json`.

import { readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import ops from '../generated/ops.json' with { type: 'json' };
import type { BuiltConnector, BuiltFunction, BuiltQueue } from '../app.js';

type Node = { type: string; start: number; end: number; [key: string]: any };

const BUILDERS = new Set(['query', 'mutation', 'action', 'internalQuery', 'internalMutation', 'internalAction', 'job', 'webhook', 'pachcaEvent', 'widget', 'cron']);
/** Поля объявления, которые сборка читает из кода: только литералы. */
const LITERAL_FIELDS = new Set(['docs', 'callers', 'db', 'files', 'pachca', 'apps', 'calls', 'timeout', 'signature', 'allow', 'id']);
const DB_READ = new Set(['query', 'get']);
const DB_WRITE = new Set(['insert', 'patch', 'delete']);
const FILES_WRITE = new Set(['generateUploadUrl', 'delete']);
/** Методы `ctx.scheduler`, которые берут номер задания или расписания. */
const BY_ID = new Set(['cancel', 'update', 'pause', 'resume', 'remove']);
/** Поля `ctx`, которые читают как значение. */
const VALUES = new Set(['actor', 'app', 'run']);
const scopeOf: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ops as Record<string, { scope: string }>).map(([k, v]) => [k, v.scope]));
const FILE_SCOPES: Readonly<Record<string, string>> = { uploadFile: 'uploads:write', saveFile: 'files:read' };

/** Что функция использует из `ctx`, как видно из кода её обработчика. */
export interface Usage {
  /** `ctx` передан туда, чей тип `Ctx<…>` из кода не прочитать: использование видно не целиком, предупреждений о лишнем нет. */
  escaped: boolean;
  /** Хелперы, которым передан `ctx`: использованными считаются права из их типа `Ctx<…>`. */
  helpers: { name: string; index: number; from?: string; at: string }[];
  /** `ctx` передан в код, который сборка не находит (метод объекта, пакет): место и что вызвано. */
  hidden: string[];
  read: Set<string>;
  write: Set<string>;
  scopes: { bot: Set<string>; user: Set<string> };
  /** Функции других приложений: `имя:сторона:модуль.функция`. */
  apps: Set<string>;
  calls: Set<string>;
  /** Функции, которые выполняются в том же запросе (`ctx.runQuery`, `ctx.runMutation`). */
  runs: Set<string>;
  /** Функции, которые ставятся в очередь: от бота (`runAfter`, `runAt`, `create` с `as: "bot"`) и от имени сотрудника (`as: "user"`). */
  queue: { bot: Set<string>; user: Set<string> };
  /** Функции кнопок и опросов виджета (`api.модуль.функция` в блоках): их вызывает человек, а не сам виджет. */
  buttons: Set<string>;
  /** Отменяет задания и меняет расписания: метод берёт номер, а не ссылку, поэтому нужную функцию в `calls` из кода не узнать. */
  cancels: boolean;
  /** Хосты адресов `ctx.fetch`; `null`, если хотя бы один адрес не виден из кода. */
  hosts: Set<string> | null;
  files: 'none' | 'read' | 'write';
}

export interface LintResult {
  problems: string[];
  usage: Map<string, Usage>;
  /** Кого вызывает функция `модуль.функция`, вместе с хелперами, которым она передаёт `ctx`. `null`, если объявления в коде нет. */
  trace: (fn: string) => Trace | null;
}

/** Вызовы функции, которые видно из её кода и кода хелперов. */
export interface Trace {
  /** Что она ставит в очередь и от чьего имени: `queue` в app.json. */
  queue: BuiltQueue;
  /** Все функции, вызов которых виден. */
  seen: Set<string>;
  /** Места, где `ctx` уходит в код, который сборка не читает. */
  hidden: string[];
  /** Отменяет задания или меняет расписания по номеру: такую функцию из `calls` по коду не узнать. */
  cancels: boolean;
}

let parser: ((file: string, code: string, o: { lang: 'ts' }) => { program: Node; errors: unknown[] }) | undefined;
async function loadParser() {
  parser ??= ((await import('vite')) as unknown as { parseSync: typeof parser }).parseSync;
  return parser!;
}

const children = (n: Node): Node[] =>
  Object.entries(n).flatMap(([k, v]) =>
    k === 'parent' ? [] : Array.isArray(v) ? v.filter((x) => x && typeof x.type === 'string') : v && typeof v === 'object' && typeof v.type === 'string' ? [v] : []
  );

function walk(n: Node, visit: (n: Node, parent: Node | null) => void, parent: Node | null = null) {
  visit(n, parent);
  for (const c of children(n)) walk(c, visit, n);
}

/** Имена, которые вводит шаблон: `x`, `{ a, b: c }`, `[d]`, `...rest`, `e = 1`. */
const bound = (p: Node | null | undefined): string[] => {
  if (!p) return [];
  if (p.type === 'Identifier') return [p.name];
  if (p.type === 'ObjectPattern') return (p.properties as Node[]).flatMap((x) => bound(x.type === 'Property' ? x.value : x));
  if (p.type === 'ArrayPattern') return (p.elements as (Node | null)[]).flatMap(bound);
  return bound(p.type === 'RestElement' ? p.argument : p.type === 'AssignmentPattern' ? p.left : null);
};

/** Снять `as const`, `satisfies`, `!` и скобки. */
const bare = (n: Node | null | undefined): Node | null | undefined => {
  while (n && (n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' || n.type === 'TSNonNullExpression' || n.type === 'ParenthesizedExpression'))
    n = n.expression;
  return n;
};

function isLiteral(raw: Node | null | undefined): boolean {
  const n = bare(raw);
  if (!n) return false;
  switch (n.type) {
    case 'Literal':
      return true;
    case 'TemplateLiteral':
      return n.expressions.length === 0;
    case 'UnaryExpression':
      return n.operator === '-' && bare(n.argument)?.type === 'Literal';
    case 'ArrayExpression':
      return n.elements.every((e: Node | null) => e !== null && isLiteral(e));
    case 'ObjectExpression':
      return n.properties.every((p: Node) => p.type === 'Property' && !p.computed && p.kind === 'init' && !p.method && isLiteral(p.value));
    default:
      return false;
  }
}

const keyName = (p: Node): string | undefined => (p.computed ? undefined : p.key.type === 'Identifier' ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : undefined);

/** Статическая цепочка `a.b.c` или `null`, если в ней есть вычисляемая часть. */
function chain(n: Node): string[] | null {
  n = bare(n)!;
  if (n.type === 'Identifier') return [n.name];
  if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
    const head = chain(n.object);
    return head && [...head, n.property.name];
  }
  return null;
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
  escaped: false, helpers: [], hidden: [], read: new Set(), write: new Set(), scopes: { bot: new Set(), user: new Set() }, apps: new Set(), calls: new Set(), runs: new Set(),
  queue: { bot: new Set(), user: new Set() }, buttons: new Set(), cancels: false, hosts: new Set(), files: 'none',
});

/** Права хелпера из типа его параметра `Ctx<{ … }>`. `hosts: null`: есть подключение, его хост по типу не узнать. */
interface HelperRights {
  read: string[];
  write: string[];
  bot: string[];
  user: string[];
  apps: string[];
  calls: string[];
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

/** Строки кортежа типов (`["notes", "tags"]`) или `null`, если в нём есть не литералы. */
function typeStrings(t: Node | undefined): string[] | null {
  if (!t) return [];
  if (t.type !== 'TSTupleType') return null;
  const out = (t.elementTypes as Node[]).map((e) => (e.type === 'TSLiteralType' && typeof e.literal.value === 'string' ? (e.literal.value as string) : null));
  return out.every((x) => x !== null) ? (out as string[]) : null;
}

/** Функции других приложений из типа `{ metabase: { user: ["reports.sql"] } }` как `имя:сторона:функция` или `null`, если он не литералами. */
function typeApps(t: Node | undefined): string[] | null {
  if (!t) return [];
  if (t.type !== 'TSTypeLiteral') return null;
  const out: string[] = [];
  for (const [app, sides] of typeFields(t)) {
    for (const [side, list] of typeFields(sides)) {
      const fns = typeStrings(list);
      if (!fns) return null;
      out.push(...fns.map((fn) => `${app}:${side}:${fn}`));
    }
  }
  return out;
}

/** Права из типа `Ctx<{ … }>` или его имени в этом же файле; `null`: тип другой или не литералами. */
function ctxRights(t: Node | undefined, aliases: ReadonlyMap<string, Node>): HelperRights | null {
  if (t?.type !== 'TSTypeReference' || t.typeName.type !== 'Identifier') return null;
  if (t.typeName.name !== 'Ctx') {
    const own = aliases.get(t.typeName.name);
    return own && own !== t ? ctxRights(own, new Map([...aliases].filter(([k]) => k !== t.typeName.name))) : null;
  }
  const arg = (t.typeArguments ?? t.typeParameters)?.params?.[0] as Node | undefined;
  if (arg?.type !== 'TSTypeLiteral') return null;
  const fields = typeFields(arg);
  const [db, pachca] = [typeFields(fields.get('db')), typeFields(fields.get('pachca'))];
  const [read, write, bot, user, calls] = [db.get('read'), db.get('write'), pachca.get('bot'), pachca.get('user'), fields.get('calls')].map(typeStrings);
  const apps = typeApps(fields.get('apps'));
  if (!read || !write || !bot || !user || !calls || !apps) return null;
  const files = fields.get('files');
  return { read, write, bot, user, apps, calls, hosts: typeStrings(fields.get('fetch')), files: !files ? 'none' : files.type === 'TSLiteralType' && files.literal.value === 'read' ? 'read' : 'write' };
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
  usage: Map<string, Usage>;
  /** Объявленные в файле функции по имени константы. */
  fns: Map<string, Usage>;
  /** Экспорты файла: имя константы в нём (`name`) или в другом файле (`from`). `all`: файлы из `export *`. */
  exports: { names: Map<string, { name: string; from?: string }>; all: string[] };
  /** Подключения с коннекторами и аудитории, объявленные в файле (`const x = connection(…)`). */
  declared: { connection: Set<string>; audience: Set<string> };
  imported: Imported[];
  /** Функции файла: права каждого параметра `Ctx<…>` (`null`, если это не он). */
  helpers: Map<string, (HelperRights | null)[]>;
  /** Что функция файла делает с параметром `index`, если передать в него `ctx`: `null`, если такого имени или параметра нет. */
  bodyOf: (name: string, index: number) => Usage | null;
  /** Виджеты файла. */
  widgets: Usage[];
  /** Ссылки `api.модуль.функция` вне объявлений: из них хелперы собирают кнопки виджетов. */
  refs: Set<string>;
}

const GENERATED_SERVER = /(^|\/)_generated\/server(\.\w+)?$/;
const GENERATED_API = /(^|\/)_generated\/api(\.\w+)?$/;
const GENERATED_APPS = /(^|\/)_generated\/apps(\.\w+)?$/;

function lintFile(rel: string, program: Node, code: string): FileLint {
  const problems: string[] = [];
  const usage = new Map<string, Usage>();
  const fns: FileLint['fns'] = new Map();
  const lineOf = (n: Node) => code.slice(0, n.start).split('\n').length;
  const at = (n: Node) => `${rel}:${lineOf(n)}`;
  /** Файл своего импорта без расширения относительно корня приложения. */
  const fileFrom = (from: string) => normalize(join(dirname(rel), from)).replace(/\.(c|m)?tsx?$/, '').replace(/\.js$/, '');

  const builders = new Map<string, string>();
  const connectionFns = new Set<string>();
  const connectionVars = new Set<string>();
  const connectorFns = new Set<string>();
  const connectorVars = new Set<string>();
  const audienceFns = new Set<string>();
  const audienceVars = new Set<string>();
  /** Имена из своих модулей: подключением или аудиторией их признаёт файл, откуда импорт. */
  const importedVars = new Map<string, { imported: string; from: string }>();
  const imported: Imported[] = [];
  const apiVars = new Set<string>();
  /** Другие приложения из `_generated/apps`: имя в файле и имя привязки. */
  const appVars = new Map<string, string>();
  for (const s of program.body as Node[]) {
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
      if (GENERATED_API.test(from) && imported === 'api') apiVars.add(sp.local.name);
      if (GENERATED_APPS.test(from)) appVars.set(sp.local.name, imported);
      if (server && BUILDERS.has(imported)) builders.set(sp.local.name, imported);
      else if (from === '@pachca/app-sdk/server' && imported === 'connection') connectionFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'connector') connectorFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'audience') audienceFns.add(sp.local.name);
      else if (from === '@pachca/app-sdk/server' && imported === 'createFunctions')
        problems.push(`${at(sp)}: createFunctions вызывает только _generated/server: строители импортируйте оттуда, иначе сборка не прочитает объявления`);
      // Импорт из своего модуля может быть подключением, коннектором или аудиторией: это проверяется по файлу, откуда импорт
      else if (from.startsWith('.') && !/(^|\/)_generated\//.test(from)) importedVars.set(sp.local.name, { imported, from: fileFrom(from) });
    }
  }
  const exports: FileLint['exports'] = { names: new Map(), all: [] };
  for (const s of program.body as Node[]) {
    const from = s.source && String(s.source.value).startsWith('.') ? fileFrom(String(s.source.value)) : undefined;
    if (s.type === 'ExportAllDeclaration' && from !== undefined && !s.exported) exports.all.push(from);
    if (s.type !== 'ExportNamedDeclaration' || (s.source && from === undefined)) continue;
    for (const d of (s.declaration?.declarations ?? []) as Node[]) if (d.id.type === 'Identifier') exports.names.set(d.id.name, { name: d.id.name });
    if (s.declaration?.id?.type === 'Identifier') exports.names.set(s.declaration.id.name, { name: s.declaration.id.name });
    for (const sp of s.specifiers as Node[]) {
      const [local, exported] = [sp.local, sp.exported].map((x: Node) => String(x.name ?? x.value)) as [string, string];
      const imp = from === undefined ? importedVars.get(local) : undefined;
      exports.names.set(exported, imp ? { name: imp.imported, from: imp.from } : { name: local, from });
    }
  }
  const module = rel.startsWith('server/') && !rel.slice(7).includes('/') ? basename(rel, '.ts') : null;
  /** Константы, которые файл экспортирует: `export const x` и `export { x }`. */
  const exported = new Set<string>();
  for (const s of program.body as Node[]) {
    if (s.type !== 'ExportNamedDeclaration' || s.source) continue;
    for (const d of (s.declaration?.declarations ?? []) as Node[]) if (d.id.type === 'Identifier') exported.add(d.id.name);
    for (const sp of s.specifiers as Node[]) if (sp.local.type === 'Identifier') exported.add(sp.local.name);
  }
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

  /** Имена внутри функции, которые заслоняет её параметр или переменная: `run: ({ query }) => …` это не строитель. */
  const shadowed = new Set<Node>();
  walk(program, (fn) => {
    if (!Array.isArray(fn.params) || !/Function/.test(fn.type)) return;
    const body = (fn.body?.type === 'BlockStatement' ? fn.body.body : []) as Node[];
    const own = [...(fn.params as Node[]), ...body.flatMap((s) => (s.type === 'VariableDeclaration' ? (s.declarations as Node[]).map((d) => d.id) : []))].flatMap(bound);
    const names = own.filter((name) => builders.has(name));
    if (names.length) walk(fn, (n) => void (n.type === 'Identifier' && names.includes(n.name) && shadowed.add(n)));
  });

  walk(program, (n, parent) => {
    // Строитель только вызывается: псевдоним или передача значением прячут объявление от сборки
    if (n.type === 'Identifier' && builders.has(n.name) && !shadowed.has(n) && parent && parent.type !== 'ImportSpecifier' && !(parent.type === 'CallExpression' && parent.callee === n)) {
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
    }
    if (n.type !== 'CallExpression' || n.callee.type !== 'Identifier') return;
    if (connectionFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: connection({...}) только литералами: сборка читает подключение из кода как есть`);
      return;
    }
    if (connectorFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: connector({...}) только литералами: сборка читает коннектор из кода как есть`);
      return;
    }
    if (audienceFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: audience({ name, docs }) только литералом: название и описание аудитории видит админ, сборка читает его из кода как есть`);
      if (parent?.type !== 'VariableDeclarator' || parent.id.type !== 'Identifier')
        problems.push(`${at(n)}: аудиторию объявляйте экспортом модуля server/: export const planners = audience({ name: "Планировщики", docs: "…" }), имя экспорта это имя аудитории`);
      return;
    }
    const kind = shadowed.has(n.callee) ? undefined : builders.get(n.callee.name);
    if (!kind) return;
    if (kind === 'cron') {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: cron({...}) только литералами: сборка читает расписание из кода как есть, функцию и время подтверждает человек`);
      if (!module || parent?.type !== 'VariableDeclarator' || parent.id.type !== 'Identifier' || !exported.has(parent.id.name))
        problems.push(`${at(n)}: расписание объявляйте экспортом модуля server/: export const morning = cron({ docs: "…", run: "модуль.функция", … }), имя экспорта это имя расписания`);
      return;
    }
    const def = bare(n.arguments[kind === 'pachcaEvent' ? 1 : 0]);
    if (kind === 'pachcaEvent' && !isLiteral(n.arguments[0])) problems.push(`${at(n)}: тип события pachcaEvent только литералом`);
    if (def?.type !== 'ObjectExpression') {
      problems.push(`${at(n)}: объявление ${kind}({...}) пишется объектом прямо в вызове: сборка и отчёт читают его из кода`);
      return;
    }
    let name: string | undefined;
    const decl = parent?.type === 'VariableDeclarator' ? parent : null;
    if (module && decl?.id.type === 'Identifier') name = `${module}.${decl.id.name}`;
    const u = newUsage();
    if (name) usage.set(name, u);
    if (decl?.id.type === 'Identifier') fns.set(decl.id.name, u);
    declarations.add(n);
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
      if (key === 'fetch') {
        const arr = bare(p.value);
        const ok =
          arr?.type === 'ArrayExpression' &&
          arr.elements.every((e: Node | null) => {
            const x = bare(e);
            return x && ((x.type === 'Literal' && typeof x.value === 'string') || (x.type === 'Identifier' && fromCode(x, 'connection')));
          });
        if (!ok) problems.push(`${at(p)}: fetch это список хостов литералами, подключений (connection) и коннекторов (connector), объявленных в server/`);
      }
      if (key === 'audiences') {
        const arr = bare(p.value);
        const ok =
          arr?.type === 'ArrayExpression' &&
          arr.elements.every((e: Node | null) => {
            const x = bare(e);
            return x?.type === 'Identifier' && fromCode(x, 'audience');
          });
        if (!ok) problems.push(`${at(p)}: audiences это список аудиторий (audience), объявленных в server/, по имени: audiences: [planners]`);
      }
      if (key === 'handler') {
        const fn = bare(p.value);
        if (fn?.type !== 'ArrowFunctionExpression' && fn?.type !== 'FunctionExpression') {
          problems.push(`${at(p)}: handler пишется функцией прямо в объявлении`);
          continue;
        }
        if (kind === 'widget') collectRefs(fn.body, u.buttons);
        const param = fn.params[0];
        if (param && param.type !== 'Identifier') problems.push(`${at(param)}: ctx берите целиком (handler: async (ctx, args) => …), без деструктуризации`);
        else if (param) roots.push({ param, body: fn.body, usage: u });
      }
    }
  });

  collectRefs(program, refs);

  // Хелперы: параметр с типом Ctx<…> проверяется как ctx функции
  const bodies = new Map<Node, Usage>();
  walk(program, (n) => {
    if (n.type !== 'FunctionDeclaration' && n.type !== 'ArrowFunctionExpression' && n.type !== 'FunctionExpression') return;
    for (const param of n.params as Node[]) {
      const t = param.typeAnnotation?.typeAnnotation;
      if (param.type === 'Identifier' && t?.type === 'TSTypeReference' && t.typeName.type === 'Identifier' && t.typeName.name === 'Ctx') {
        bodies.set(param, newUsage());
        roots.push({ param, body: n.body, usage: bodies.get(param)! });
      }
    }
  });

  const aliases = new Map<string, Node>();
  const helpers: FileLint['helpers'] = new Map();
  const named = new Map<string, Node>();
  walk(program, (n) => {
    if (n.type === 'TSTypeAliasDeclaration') aliases.set(n.id.name, n.typeAnnotation);
  });
  walk(program, (n) => {
    const fn = n.type === 'FunctionDeclaration' ? n : n.type === 'VariableDeclarator' ? bare(n.init) : null;
    if (!fn || n.id?.type !== 'Identifier' || !['FunctionDeclaration', 'ArrowFunctionExpression', 'FunctionExpression'].includes(fn.type)) return;
    helpers.set(n.id.name, (fn.params as Node[]).map((p) => ctxRights(p.typeAnnotation?.typeAnnotation, aliases)));
    named.set(n.id.name, fn);
  });

  /** Собрать в `u`, к чему код `body` обращается через `ctx` с именем параметра `param`. */
  const follow = (param: Node, body: Node, u: Usage, problem: (m: string) => void) => {
    const name = param.name as string;
    walk(body, (n, parent) => {
      if (n.type !== 'Identifier' || n.name !== name || !parent) return;
      if (parent.type === 'MemberExpression' && parent.property === n && !parent.computed) return;
      if ((parent.type === 'Property' && parent.key === n && !parent.shorthand) || parent.type === 'TSTypeReference') return;
      if (parent.type === 'CallExpression' && parent.arguments.includes(n)) {
        const callee = bare(parent.callee);
        if (callee?.type !== 'Identifier') {
          u.escaped = true;
          u.hidden.push(`${at(n)}: ${name} передан в ${code.slice(parent.callee.start, parent.callee.end)}`);
        } else {
          const imp = importedVars.get(callee.name);
          u.helpers.push({ name: imp?.imported ?? callee.name, index: parent.arguments.indexOf(n), from: imp?.from, at: `${at(n)}: ${name} передан в ${callee.name}` });
        }
        return;
      }
      if (parent.type !== 'MemberExpression' || parent.object !== n) {
        problem(`${at(n)}: ${name} используйте как ${name}.db, ${name}.pachca и т. д. или передавайте хелперу целиком: так видно, к чему функция обращается`);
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
        problem(`${at(top)}: вычисляемый доступ к ${name} (${code.slice(top.start, top.end)}): пишите метод как есть, чтобы права были видны из кода`);
        return;
      }
      const call = up?.type === 'CallExpression' && up.callee === top ? up : null;
      if (path[1] === 'apps') {
        const used = path.length === 2 && call ? appCall(body, call, appVars) : null;
        if (used) u.apps.add(used);
        else problems.push(`${at(top)}: ${name}.apps вызывайте одним выражением до функции, приложение это переменная из _generated/apps: ${name}.apps(metabase).user.модуль.функция(…): так видно, какую функцию вызывает код`);
        return;
      }
      // Части ctx только вызываются как есть: значение ctx.db или ctx.pachca.bot.messages можно увести в any и звать что угодно
      if (!call && !VALUES.has(path[1]!)) {
        problem(`${at(top)}: ${code.slice(top.start, top.end)} вызывайте методом как есть (${name}.db.query("…"), ${name}.pachca.bot.messages.createMessage(…)), не берите значением`);
        return;
      }
      record(path.slice(1), call, u, (msg) => problem(`${at(call ?? top)}: ${msg}`));
    });
  };
  for (const { param, body, usage: u } of roots) follow(param, body, u, (m) => problems.push(m));

  // Хелпер с другим типом параметра (не Ctx<…>) читается, только когда функция передала ему ctx
  const bodyOf: FileLint['bodyOf'] = (name, index) => {
    const fn = named.get(name);
    const param = fn?.params[index] as Node | undefined;
    if (!fn || param?.type !== 'Identifier') return null;
    const known = bodies.get(param);
    if (known) return known;
    const u = newUsage();
    bodies.set(param, u);
    follow(param, fn.body, u, (m) => u.hidden.push(m));
    return u;
  };
  return { problems, usage, fns, exports, declared: { connection: new Set([...connectionVars, ...connectorVars]), audience: audienceVars }, imported, helpers, bodyOf, widgets, refs };
}

/** Родитель узла внутри `root` (линтер не хранит родителей, а дерево у функции небольшое). */
function parentOf(root: Node, target: Node): Node | null {
  let found: Node | null = null;
  walk(root, (n, p) => {
    if (n === target) found = p;
  });
  return found;
}

/** Функция из `ctx.apps(metabase).user.модуль.функция(…)` как `имя:сторона:модуль.функция`, `null`, если вызов записан иначе. */
function appCall(root: Node, call: Node, appVars: ReadonlyMap<string, string>): string | null {
  const arg = bare(call.arguments[0]);
  const app = arg?.type === 'Identifier' ? appVars.get(arg.name) : undefined;
  if (app === undefined) return null;
  const path: string[] = [];
  let top = call;
  let up = parentOf(root, top);
  while (up && up.type === 'MemberExpression' && up.object === top && !up.computed && up.property.type === 'Identifier') {
    path.push(up.property.name);
    top = up;
    up = parentOf(root, top);
  }
  const called = up?.type === 'CallExpression' && up.callee === top;
  return called && path.length === 3 && (path[0] === 'user' || path[0] === 'bot') ? `${app}:${path[0]}:${path[1]}.${path[2]}` : null;
}

/** Имена функций в ссылке: `internal.модуль.функция` или выбор из таких ссылок (`a ? internal.m.f : internal.m.g`). */
function refNames(n: Node | null | undefined): string[] | null {
  if (!n) return null;
  if (n.type === 'ConditionalExpression') {
    const [x, y] = [refNames(bare(n.consequent)), refNames(bare(n.alternate))];
    return x && y ? [...x, ...y] : null;
  }
  const ref = chain(n);
  return ref && ref.length === 3 ? [`${ref[1]}.${ref[2]}`] : null;
}

function record(path: string[], call: Node | null, u: Usage, problem: (m: string) => void) {
  const [head, a, b, c] = path;
  const arg = (i: number) => (call ? bare(call.arguments[i]) : undefined);
  if (head === 'db' && a && call) {
    const t = arg(0);
    if (t?.type !== 'Literal' || typeof t.value !== 'string') return problem(`таблица в ctx.db.${a} только строкой: ctx.db.${a}("notes", …)`);
    if (DB_READ.has(a)) u.read.add(t.value);
    if (DB_WRITE.has(a)) u.write.add(t.value);
  } else if ((head === 'runQuery' || head === 'runMutation') && call) {
    const names = refNames(arg(0));
    if (!names) return problem(`ссылка в ctx.${head} только как есть: ctx.${head}(internal.модуль.функция, …)`);
    for (const n of names) u.calls.add(n), u.runs.add(n);
  } else if (head === 'scheduler' && (a === 'runAfter' || a === 'runAt') && call) {
    const names = refNames(arg(1));
    if (!names) return problem(`ссылка в ctx.scheduler.${a} только как есть: ctx.scheduler.${a}(…, internal.модуль.функция, …)`);
    for (const n of names) u.calls.add(n), u.queue.bot.add(n);
  } else if (head === 'scheduler' && (a === 'create' || a === 'update') && call) {
    if (a === 'update') u.cancels = true;
    const o = arg(a === 'create' ? 0 : 1);
    const field = (name: string) =>
      bare((o?.type === 'ObjectExpression' ? (o.properties as Node[]).find((p) => p.type === 'Property' && keyName(p) === name) : undefined)?.value);
    const run = field('run');
    if (!run && a === 'update') return;
    const names = refNames(run);
    const start = a === 'create' ? '{ name: "…", ' : 'id, { ';
    if (!names) return problem(`run в ctx.scheduler.${a} только ссылкой прямо в вызове: ctx.scheduler.${a}(${start}run: internal.модуль.функция, … })`);
    for (const n of names) u.calls.add(n);
    const as = field('as');
    const side = as?.type === 'Literal' && (as.value === 'bot' || as.value === 'user') ? (as.value as 'bot' | 'user') : undefined;
    if (!side) return problem(`as в ctx.scheduler.${a} только литералом прямо в вызове, "bot" или "user": ctx.scheduler.${a}(${start}as: "bot", run: internal.модуль.функция, … })`);
    for (const n of names) u.queue[side].add(n);
  } else if (head === 'scheduler' && BY_ID.has(a!)) {
    u.cancels = true;
  } else if (head === 'fetch' && call) {
    const host = urlHost(arg(0) as Node);
    if (host === null) u.hosts = null;
    else u.hosts?.add(host);
  } else if (head === 'files' && a) {
    u.files = FILES_WRITE.has(a) || u.files === 'write' ? 'write' : 'read';
  } else if (head === 'pachca' && (a === 'bot' || a === 'user') && b) {
    const scope = FILE_SCOPES[b] ?? (c ? scopeOf[`${b}.${c}`] : undefined);
    if (scope) u.scopes[a].add(scope);
  }
}

/** Проверки исходников сервера: собственные файлы из графа сборки, без `node_modules` и `_generated`. */
export async function lintSources(dir: string, inputs: string[]): Promise<LintResult> {
  const parse = await loadParser();
  const problems: string[] = [];
  const usage = new Map<string, Usage>();
  const declared = new Map<string, FileLint['declared']>();
  const imported: Imported[] = [];
  const helpers = new Map<string, FileLint['helpers']>();
  const files = new Map<string, FileLint>();
  const fileOf = new Map<Usage, string>();
  const widgets: Usage[] = [];
  const refs = new Set<string>();
  for (const rel of inputs) {
    if (!/\.(c|m)?tsx?$/.test(rel) || /(^|\/)node_modules\/|^_generated\//.test(rel) || rel.startsWith('..') || rel.startsWith('/')) continue;
    const code = readFileSync(join(dir, rel), 'utf8');
    const { program } = parse(rel, code, { lang: rel.endsWith('x') ? ('tsx' as 'ts') : 'ts' });
    const r = lintFile(rel, program, code);
    problems.push(...r.problems);
    const file = rel.replace(/\.(c|m)?tsx?$/, '');
    for (const [k, v] of r.usage) usage.set(k, v);
    declared.set(file, r.declared);
    helpers.set(file, r.helpers);
    files.set(file, r);
    for (const u of r.fns.values()) fileOf.set(u, file);
    imported.push(...r.imported);
    widgets.push(...r.widgets);
    for (const ref of r.refs) refs.add(ref);
  }
  for (const u of widgets) for (const ref of refs) u.buttons.add(ref);
  const fileAt = (from: string) => (files.has(from) ? from : `${from}/index`);
  /** Где объявлено имя, которое экспортирует файл: `export { x as y }` и реэкспорты ведут к файлу с самим объявлением. */
  const originOf = (file: string, name: string, trail: readonly string[] = []): { file: string; name: string } | null => {
    const f = files.get(file);
    if (!f || trail.includes(file)) return null;
    const next = [...trail, file];
    const e = f.exports.names.get(name);
    if (e) return e.from === undefined ? { file, name: e.name } : originOf(fileAt(e.from), e.name, next);
    for (const from of f.exports.all) {
      const o = originOf(fileAt(from), name, next);
      if (o) return o;
    }
    return null;
  };
  // По коду обработчика и всех хелперов, до которых доходит ctx. Тип хелпера тут не помогает: calls в нём не говорит, от чьего
  // имени задание
  const trace: LintResult['trace'] = (fn) => {
    const [module, name] = fn.split('.') as [string, string];
    const origin = originOf(`server/${module}`, name);
    const root = origin && files.get(origin.file)!.fns.get(origin.name);
    if (!origin || !root) return null;
    const [bot, user, seen, done] = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<Usage>()];
    const hidden: string[] = [];
    let cancels = false;
    const visit = (u: Usage, file: string) => {
      if (done.has(u)) return;
      done.add(u);
      for (const n of u.queue.bot) bot.add(n);
      for (const n of u.queue.user) user.add(n);
      for (const n of [...u.runs, ...u.queue.bot, ...u.queue.user, ...u.buttons]) seen.add(n);
      hidden.push(...u.hidden);
      cancels ||= u.cancels;
      for (const h of u.helpers) {
        const at = h.from === undefined ? { file, name: h.name } : originOf(fileAt(h.from), h.name);
        const body = at && files.get(at.file)!.bodyOf(at.name, h.index);
        if (body) visit(body, at.file);
        else hidden.push(h.at);
      }
    };
    visit(root, origin.file);
    return { queue: { bot: [...bot].sort(), user: [...user].sort() }, seen, hidden, cancels };
  };
  // Права хелперов: из их типа Ctx<…>, когда прочитаны все файлы. Тип не прочитать: использование функции видно не целиком
  for (const u of usage.values()) {
    for (const h of u.helpers) {
      const file = h.from === undefined ? helpers.get(fileOf.get(u)!) : (helpers.get(h.from) ?? helpers.get(`${h.from}/index`));
      const rights = file?.get(h.name)?.[h.index];
      if (!rights) {
        u.escaped = true;
        continue;
      }
      for (const t of rights.read) u.read.add(t);
      for (const t of rights.write) u.write.add(t);
      for (const s of rights.bot) u.scopes.bot.add(s);
      for (const s of rights.user) u.scopes.user.add(s);
      for (const a of rights.apps) u.apps.add(a);
      for (const c of rights.calls) u.calls.add(c);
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
  return { problems, usage, trace };
}

/**
 * `queue` функций для app.json: что каждая ставит в очередь и от чьего имени. Есть у функций с `calls`. Если вызов функции из `calls`
 * не виден, потому что `ctx` ушёл в код, который сборка не читает, это ошибка: личное расписание, которого нет в app.json,
 * платформа не создаст.
 */
export function withQueue<F extends BuiltFunction>(functions: Readonly<Record<string, F>>, trace: LintResult['trace']): { functions: Record<string, F>; problems: string[] } {
  const problems: string[] = [];
  const out: Record<string, F> = {};
  for (const [fn, f] of Object.entries(functions)) {
    out[fn] = f;
    if (!f.calls?.length) continue;
    const t = trace(fn);
    if (!t) {
      problems.push(`${fn}: объявление функции не нашлось в коде: пишите её как export const в server/ или реэкспортом из своего файла`);
      continue;
    }
    out[fn] = { ...f, queue: t.queue };
    const lost = t.hidden.length && !t.cancels ? f.calls.filter((c) => !t.seen.has(c)) : [];
    if (lost.length)
      problems.push(
        `${fn}: по коду не видно, как вызывается ${lost.join(', ')} из calls. ${t.hidden[0]}, а сборка читает только функции из server/, объявленные как function или const. ` +
          'Передавайте ctx в такую функцию или вызывайте прямо в обработчике'
      );
  }
  return { functions: out, problems };
}

/** Объявленное, но не использованное: метод Пачки, функция другого приложения, таблица, подключение, коннектор, ссылка из `calls`, файлы. */
export function usageWarnings(
  usage: Map<string, Usage>,
  functions: Readonly<Record<string, BuiltFunction>>,
  connectors: Readonly<Record<string, BuiltConnector>> = {}
): string[] {
  const out: string[] = [];
  const owner = new Map(Object.entries(connectors).flatMap(([name, c]) => c.hosts.map((h) => [h, name] as const)));
  for (const [fn, f] of Object.entries(functions)) {
    const u = usage.get(fn);
    if (!u || u.escaped) continue;
    const unused = (what: string, list: readonly string[] | undefined, used: { has(x: string): boolean }) => {
      for (const x of list ?? []) if (!used.has(x)) out.push(`${fn}: ${what} ${x} объявлено, но не используется: уберите из объявления`);
    };
    unused('db.read', f.db?.read?.filter((t) => !(f.db?.write ?? []).includes(t)), u.read);
    unused('db.write', f.db?.write?.filter((t) => !u.read.has(t)), new Set([...u.write]));
    for (const t of f.db?.write ?? []) if (!u.write.has(t) && u.read.has(t)) out.push(`${fn}: ${t} только читается: перенесите в db.read`);
    unused('pachca.bot', f.pachca?.bot, u.scopes.bot);
    unused('pachca.user', f.pachca?.user?.filter((s) => s !== 'profile:read' || u.scopes.user.size === 0), u.scopes.user);
    for (const [app, sides] of Object.entries(f.apps ?? {})) {
      for (const side of ['user', 'bot'] as const) unused(`apps.${app}.${side}`, sides[side], { has: (fn) => u.apps.has(`${app}:${side}:${fn}`) });
    }
    if (!u.cancels) unused('calls', f.calls, new Set([...u.calls, ...u.buttons]));
    if (u.hosts) {
      // Коннектор берут целиком: один из его хостов достаточно, чтобы запись `fetch: [sentry]` была нужна
      const byConnector = new Map<string, string[]>();
      for (const h of f.fetch ?? []) {
        const name = owner.get(h);
        if (name !== undefined) byConnector.set(name, [...(byConnector.get(name) ?? []), h]);
      }
      unused('fetch', f.fetch?.filter((h) => !owner.has(h)), u.hosts);
      for (const [name, hosts] of byConnector) {
        if (!hosts.some((h) => u.hosts!.has(h))) out.push(`${fn}: fetch: коннектор ${name} объявлен, но его хосты не используются: уберите из объявления`);
      }
    }
    if (f.files && u.files === 'none') out.push(`${fn}: files объявлено, но не используется: уберите из объявления`);
    if (f.files === 'write' && u.files === 'read') out.push(`${fn}: файлы только читаются: files: "read"`);
  }
  return out;
}
