// Линтер `check`: объявления только литералами, к `ctx` только статический доступ, предупреждение об объявленном, но
// не использованном. Цель меньше ошибок, а не безопасность: права применяет платформа по `app.json`.

import { readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import ops from '../generated/ops.json' with { type: 'json' };
import type { BuiltConnector, BuiltFunction } from '../app.js';

type Node = { type: string; start: number; end: number; [key: string]: any };

const BUILDERS = new Set(['query', 'mutation', 'action', 'internalQuery', 'internalMutation', 'internalAction', 'job', 'webhook', 'pachcaEvent', 'widget']);
/** Поля объявления, которые сборка читает из кода: только литералы. */
const LITERAL_FIELDS = new Set(['docs', 'callers', 'db', 'files', 'pachca', 'calls', 'signature', 'allow', 'id']);
const DB_READ = new Set(['query', 'get']);
const DB_WRITE = new Set(['insert', 'patch', 'delete']);
const FILES_WRITE = new Set(['generateUploadUrl', 'delete']);
const scopeOf: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ops as Record<string, { scope: string }>).map(([k, v]) => [k, v.scope]));
const FILE_SCOPES: Readonly<Record<string, string>> = { uploadFile: 'uploads:write', saveFile: 'files:read' };

/** Что функция использует из `ctx`, как видно из кода её обработчика. */
export interface Usage {
  /** `ctx` передан туда, чей тип `Ctx<…>` из кода не прочитать: использование видно не целиком, предупреждений о лишнем нет. */
  escaped: boolean;
  /** Хелперы, которым передан `ctx`: использованными считаются права из их типа `Ctx<…>`. */
  helpers: { name: string; index: number; from?: string }[];
  read: Set<string>;
  write: Set<string>;
  /** Скоупы вызванных методов Пачки: у подключённых ботов (`as`) по имени из `bot()`. */
  scopes: { bot: Set<string>; user: Set<string>; as: Map<string, Set<string>> };
  calls: Set<string>;
  /** Функции кнопок и опросов виджета (`api.модуль.функция` в блоках): их вызывает человек, а не сам виджет. */
  buttons: Set<string>;
  /** Отменяет задания: `cancel` берёт номер, а не ссылку, поэтому нужную функцию в `calls` из кода не узнать. */
  cancels: boolean;
  /** Хосты адресов `ctx.fetch`; `null`, если хотя бы один адрес не виден из кода. */
  hosts: Set<string> | null;
  files: 'none' | 'read' | 'write';
}

export interface LintResult {
  problems: string[];
  usage: Map<string, Usage>;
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
  escaped: false, helpers: [], read: new Set(), write: new Set(), scopes: { bot: new Set(), user: new Set(), as: new Map() }, calls: new Set(), buttons: new Set(), cancels: false, hosts: new Set(), files: 'none',
});

/** Метод подключённого бота в использованное; без скоупа отмечает только самого бота. */
function useBot(u: Usage, bot: string, scopes: readonly string[]) {
  const used = u.scopes.as.get(bot) ?? new Set<string>();
  for (const s of scopes) used.add(s);
  u.scopes.as.set(bot, used);
}

/** Права хелпера из типа его параметра `Ctx<{ … }>`. `hosts: null`: есть подключение, его хост по типу не узнать. */
interface HelperRights {
  read: string[];
  write: string[];
  bot: string[];
  user: string[];
  as: [string, string[]][];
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
  if (!read || !write || !bot || !user || !calls) return null;
  const bots = pachca.get('as');
  if (bots && bots.type !== 'TSTypeLiteral') return null;
  const as: [string, string[]][] = [];
  for (const [name, list] of typeFields(bots)) {
    const scopes = typeStrings(list);
    if (!scopes) return null;
    as.push([name, scopes]);
  }
  const files = fields.get('files');
  return { read, write, bot, user, as, calls, hosts: typeStrings(fields.get('fetch')), files: !files ? 'none' : files.type === 'TSLiteralType' && files.literal.value === 'read' ? 'read' : 'write' };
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

/** Вызов `ctx.pachca.as(бот).…`: имя бота по переменной узнаётся, когда прочитаны все файлы (бот бывает из другого). */
interface BotCall {
  usage: Usage;
  at: string;
  local: string;
  /** Переменная этого файла или импорт из другого. */
  imported?: { imported: string; from: string };
  scope?: string;
}

interface FileLint {
  problems: string[];
  usage: Map<string, Usage>;
  /** Подключения с коннекторами и аудитории, объявленные в файле (`const x = connection(…)`), и боты: переменная и `name` из `bot()`. */
  declared: { connection: Set<string>; audience: Set<string>; bot: Map<string, string> };
  imported: Imported[];
  botCalls: BotCall[];
  /** Функции файла: права каждого параметра `Ctx<…>` (`null`, если это не он). */
  helpers: Map<string, (HelperRights | null)[]>;
  /** Виджеты файла. */
  widgets: Usage[];
  /** Ссылки `api.модуль.функция` вне объявлений: из них хелперы собирают кнопки виджетов. */
  refs: Set<string>;
}

const GENERATED_SERVER = /(^|\/)_generated\/server(\.\w+)?$/;
const GENERATED_API = /(^|\/)_generated\/api(\.\w+)?$/;

function lintFile(rel: string, program: Node, code: string): FileLint {
  const problems: string[] = [];
  const usage = new Map<string, Usage>();
  const lineOf = (n: Node) => code.slice(0, n.start).split('\n').length;
  const at = (n: Node) => `${rel}:${lineOf(n)}`;

  const builders = new Map<string, string>();
  const connectionFns = new Set<string>();
  const connectionVars = new Set<string>();
  const connectorFns = new Set<string>();
  const connectorVars = new Set<string>();
  const audienceFns = new Set<string>();
  const audienceVars = new Set<string>();
  const botFns = new Set<string>();
  const botVars = new Map<string, string>();
  const botCalls: BotCall[] = [];
  /** Имена из своих модулей: подключением или аудиторией их признаёт файл, откуда импорт. */
  const importedVars = new Map<string, { imported: string; from: string }>();
  const imported: Imported[] = [];
  const apiVars = new Set<string>();
  /** Имена, которые файл экспортирует: `export const x = …` и `export { x }`. */
  const exportedVars = new Set<string>();
  for (const s of program.body as Node[]) {
    if (s.type === 'ExportNamedDeclaration' && !s.source) {
      for (const d of (s.declaration?.declarations ?? []) as Node[]) if (d.id.type === 'Identifier') exportedVars.add(d.id.name);
      for (const sp of (s.specifiers ?? []) as Node[]) if (sp.local.type === 'Identifier') exportedVars.add(sp.local.name);
    }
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
    }
    if (n.type !== 'CallExpression' || n.callee.type !== 'Identifier') return;
    if (botFns.has(n.callee.name)) {
      if (!isLiteral(n.arguments[0])) problems.push(`${at(n)}: bot({...}) только литералами: сборка читает подключённого бота из кода как есть`);
      const id = parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier' ? (parent.id.name as string) : undefined;
      if (!module || id === undefined || !exportedVars.has(id))
        problems.push(`${at(n)}: подключённого бота объявляйте экспортом модуля server/*.ts: export const reporter = bot({ name: "reporter", scopes: ["messages:create"] })`);
      const name = bare((bare(n.arguments[0])?.properties as Node[] | undefined)?.find((p) => p.type === 'Property' && keyName(p) === 'name')?.value);
      if (id !== undefined) botVars.set(id, name?.type === 'Literal' ? String(name.value) : name?.type === 'TemplateLiteral' ? String(name.quasis[0].value.cooked) : '');
      return;
    }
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
    const kind = builders.get(n.callee.name);
    if (!kind) return;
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
    helpers.set(n.id.name, (fn.params as Node[]).map((p) => ctxRights(p.typeAnnotation?.typeAnnotation, aliases)));
  });

  /** `ctx.pachca.as(бот).раздел.метод(…)`: цепочка обрывается на вызове `as(…)`, поэтому метод ищется вторым подъёмом от него. */
  const recordBot = (body: Node, ctx: string, path: string[], as: Node, usage: Usage) => {
    const example = `${ctx}.pachca.as(reporter).messages.createMessage(…)`;
    const arg = as.arguments.length === 1 ? bare(as.arguments[0]) : undefined;
    if (path.length > 3 || arg?.type !== 'Identifier') {
      problems.push(`${at(as)}: в ${ctx}.pachca.as только переменная с bot({...}): ${example}`);
      return;
    }
    const { top, call } = climb(body, as);
    const method = members(top, as);
    if (!method) {
      problems.push(`${at(top)}: вычисляемый доступ к ${ctx} (${code.slice(top.start, top.end)}): пишите метод как есть, чтобы права были видны из кода`);
      return;
    }
    if (!call || !method.length) {
      problems.push(`${at(top)}: ${code.slice(top.start, top.end)} вызывайте методом как есть (${example}), не берите значением`);
      return;
    }
    const local = arg.name as string;
    botCalls.push({ usage, at: at(as), local, scope: methodScope(method[0]!, method[1]), ...(botVars.has(local) ? {} : { imported: importedVars.get(local) }) });
  };

  for (const { param, body, usage: u } of roots) {
    const name = param.name as string;
    walk(body, (n, parent) => {
      if (n.type !== 'Identifier' || n.name !== name || !parent) return;
      if (parent.type === 'MemberExpression' && parent.property === n && !parent.computed) return;
      if ((parent.type === 'Property' && parent.key === n && !parent.shorthand) || parent.type === 'TSTypeReference') return;
      if (parent.type === 'CallExpression' && parent.arguments.includes(n)) {
        const callee = bare(parent.callee);
        if (callee?.type !== 'Identifier') u.escaped = true;
        else {
          const imp = importedVars.get(callee.name);
          u.helpers.push({ name: imp?.imported ?? callee.name, index: parent.arguments.indexOf(n), from: imp?.from });
        }
        return;
      }
      if (parent.type !== 'MemberExpression' || parent.object !== n) {
        problems.push(`${at(n)}: ${name} используйте как ${name}.db, ${name}.pachca и т. д. или передавайте хелперу целиком: так видно, к чему функция обращается`);
        return;
      }
      const { top, call } = climb(body, parent);
      const path = chain(top);
      if (!path) {
        problems.push(`${at(top)}: вычисляемый доступ к ${name} (${code.slice(top.start, top.end)}): пишите метод как есть, чтобы права были видны из кода`);
        return;
      }
      // Части ctx только вызываются как есть: значение ctx.db или ctx.pachca.bot.messages можно увести в any и звать что угодно
      if (!call && path[1] !== 'actor' && path[1] !== 'app') {
        problems.push(`${at(top)}: ${code.slice(top.start, top.end)} вызывайте методом как есть (${name}.db.query("…"), ${name}.pachca.bot.messages.createMessage(…)), не берите значением`);
        return;
      }
      if (call && path[1] === 'pachca' && path[2] === 'as') {
        recordBot(body, name, path, call, u);
        return;
      }
      record(path.slice(1), call, u, (msg) => problems.push(`${at(call ?? top)}: ${msg}`));
    });
  }
  return {
    problems, usage, imported, botCalls, helpers, widgets, refs,
    declared: { connection: new Set([...connectionVars, ...connectorVars]), audience: audienceVars, bot: botVars },
  };
}

/** Подняться от `from` по цепочке обращений: её верхний узел и вызов, если цепочку вызывают. */
function climb(root: Node, from: Node): { top: Node; call: Node | null } {
  let top = from;
  let up = parentOf(root, top);
  while (up && up.type === 'MemberExpression' && up.object === top) {
    top = up;
    up = parentOf(root, top);
  }
  return { top, call: up?.type === 'CallExpression' && up.callee === top ? up : null };
}

/** Имена обращений от `from` до `top` (`from.a.b`) или `null`, если среди них есть вычисляемое. */
function members(top: Node, from: Node): string[] | null {
  const out: string[] = [];
  for (let n = top; n !== from; n = n.object) {
    if (n.computed || n.property.type !== 'Identifier') return null;
    out.unshift(n.property.name);
  }
  return out;
}

/** Скоуп метода стороны `ctx.pachca`: `messages.createMessage` или файлового метода платформы. */
const methodScope = (section: string, method: string | undefined) => FILE_SCOPES[section] ?? (method ? scopeOf[`${section}.${method}`] : undefined);

/** Родитель узла внутри `root` (линтер не хранит родителей, а дерево у функции небольшое). */
function parentOf(root: Node, target: Node): Node | null {
  let found: Node | null = null;
  walk(root, (n, p) => {
    if (n === target) found = p;
  });
  return found;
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
    for (const n of names) u.calls.add(n);
  } else if (head === 'scheduler' && (a === 'runAfter' || a === 'runAt') && call) {
    const names = refNames(arg(1));
    if (!names) return problem(`ссылка в ctx.scheduler.${a} только как есть: ctx.scheduler.${a}(…, internal.модуль.функция, …)`);
    for (const n of names) u.calls.add(n);
  } else if (head === 'scheduler' && a === 'cancel') {
    u.cancels = true;
  } else if (head === 'fetch' && call) {
    const host = urlHost(arg(0) as Node);
    if (host === null) u.hosts = null;
    else u.hosts?.add(host);
  } else if (head === 'files' && a) {
    u.files = FILES_WRITE.has(a) || u.files === 'write' ? 'write' : 'read';
  } else if (head === 'pachca' && (a === 'bot' || a === 'user') && b) {
    const scope = methodScope(b, c);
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
  const botCalls: (BotCall & { file: string })[] = [];
  const helpers = new Map<string, FileLint['helpers']>();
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
    for (const [k, v] of r.usage) {
      usage.set(k, v);
      fileOf.set(v, file);
    }
    declared.set(file, r.declared);
    helpers.set(file, r.helpers);
    imported.push(...r.imported);
    botCalls.push(...r.botCalls.map((b) => ({ ...b, file })));
    widgets.push(...r.widgets);
    for (const ref of r.refs) refs.add(ref);
  }
  for (const u of widgets) for (const ref of refs) u.buttons.add(ref);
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
      for (const [bot, scopes] of rights.as) useBot(u, bot, scopes);
      for (const c of rights.calls) u.calls.add(c);
      if (rights.hosts === null) u.hosts = null;
      else for (const x of rights.hosts) u.hosts?.add(x);
      if (rights.files === 'write' || u.files === 'none') u.files = rights.files;
    }
  }
  const declaredIn = (from: string) => declared.get(from) ?? declared.get(`${from}/index`);
  for (const b of botCalls) {
    const bot = b.imported ? declaredIn(b.imported.from)?.bot.get(b.imported.imported) : declared.get(b.file)?.bot.get(b.local);
    if (bot === undefined) problems.push(`${b.at}: ${b.local} не подключённый бот: в ctx.pachca.as только переменная с bot({...}), объявленная в server/`);
    else if (bot) useBot(b.usage, bot, b.scope ? [b.scope] : []);
  }
  // Импортированное имя в fetch и audiences должно быть connection() или audience() того файла, откуда импорт
  for (const i of imported) {
    const file = declaredIn(i.from);
    if (file?.[i.kind].has(i.imported)) continue;
    problems.push(
      i.kind === 'connection'
        ? `${i.at}: ${i.local} не подключение: в fetch только хосты литералами, connection({...}) и connector({...}), объявленные в server/`
        : `${i.at}: ${i.local} не аудитория: в audiences только audience({...}), объявленные в server/`
    );
  }
  return { problems, usage };
}

/**
 * Подключённый бот и его скоупы, которых нет в `pachca.as` функции: такой вызов откажет (`undeclared`, `scope_missing`). Типы
 * его тоже не пропускают, а здесь понятный текст и защита от `as any`.
 */
export function connectedBotProblems(usage: Map<string, Usage>, functions: Readonly<Record<string, BuiltFunction>>): string[] {
  const out: string[] = [];
  for (const [fn, f] of Object.entries(functions)) {
    for (const [bot, scopes] of usage.get(fn)?.scopes.as ?? []) {
      const declared = f.pachca?.as?.[bot];
      const missing = [...scopes].filter((s) => !declared?.includes(s)).map((s) => `"${s}"`).join(', ');
      if (!declared) out.push(`${fn}: подключённого бота ${bot} нет в объявлении: добавьте pachca.as.${bot} со скоупами [${missing}]`);
      else if (missing) out.push(`${fn}: добавьте ${missing} в pachca.as.${bot} объявления функции`);
    }
  }
  return out;
}

/**
 * `action` в планировщике, которой нужен сотрудник: в задании его нет, и запросы от его имени откажут. Предупреждение, а не
 * ошибка: `action` может сама проверять `ctx.actor` и без сотрудника делать остальное. Вызвать `action` напрямую функция не
 * может, поэтому любая ссылка на неё это постановка в очередь.
 */
export function scheduledActorWarnings(
  usage: Map<string, Usage>,
  functions: Readonly<Record<string, BuiltFunction>>,
  connectors: Readonly<Record<string, BuiltConnector>> = {}
): string[] {
  const out: string[] = [];
  for (const fn of Object.keys(functions)) {
    for (const callee of usage.get(fn)?.calls ?? []) {
      const target = functions[callee];
      if (target?.kind !== 'action') continue;
      const needs = [
        ...(target.pachca?.user?.length ? ['pachca.user'] : []),
        ...Object.entries(connectors).flatMap(([name, c]) => (c.hosts.some((h) => target.fetch?.includes(h)) ? [`коннектор ${name}`] : [])),
      ];
      if (needs.length) out.push(`${fn}: ставит в очередь ${callee}, а ей нужен сотрудник (${needs.join(', ')}): в задании его нет, такие запросы откажут`);
    }
  }
  return out;
}

/** Объявленное, но не использованное: метод Пачки, таблица, подключение, коннектор, ссылка из `calls`, файлы. */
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
    const unused = (what: string, list: readonly string[] | undefined, used: Set<string>) => {
      for (const x of list ?? []) if (!used.has(x)) out.push(`${fn}: ${what} ${x} объявлено, но не используется: уберите из объявления`);
    };
    unused('db.read', f.db?.read?.filter((t) => !(f.db?.write ?? []).includes(t)), u.read);
    unused('db.write', f.db?.write?.filter((t) => !u.read.has(t)), new Set([...u.write]));
    for (const t of f.db?.write ?? []) if (!u.write.has(t) && u.read.has(t)) out.push(`${fn}: ${t} только читается: перенесите в db.read`);
    unused('pachca.bot', f.pachca?.bot, u.scopes.bot);
    unused('pachca.user', f.pachca?.user?.filter((s) => s !== 'profile:read' || u.scopes.user.size === 0), u.scopes.user);
    for (const [bot, scopes] of Object.entries(f.pachca?.as ?? {})) unused(`pachca.as.${bot}`, scopes, u.scopes.as.get(bot) ?? new Set());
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
