// Гарантии прав (contract/rights.json) на двух слоях SDK: типы (обращение без права не компилируется) и обёртка ctx
// в сборке (отказ с кодом из поля code сценария). Платформа проверяет тот же каталог своими слоями.
import { describe, expect, test } from 'vitest';
import ctxFixture from '../contract/ctx.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import transport from '../contract/pachca-transport.json' with { type: 'json' };
import rights from '../contract/rights.json' with { type: 'json' };
import { artifactProblems, type BuiltFunction } from '../src/app.ts';
import { app, bindApps, registerContracts, type RegisteredFunction } from '../src/apps.ts';
import type { AppContract } from '../src/build/apps.ts';
import { declaredCtx, type PachcaTransport } from '../src/client.ts';
import { declarationCode } from './code.ts';
import { appTypes, typecheck } from './tsc.ts';

type Access =
  | { db: string; table: string }
  | { files: string }
  | { pachca: 'bot' | 'user'; method: string; file?: 'app' }
  | { apps: string; side: 'user' | 'bot'; fn: string }
  | { fetch: string }
  | { run: 'runQuery' | 'runMutation' | 'create' | 'cancel' | 'list' | 'get'; target: string; owner?: string }
  | { caller: 'ui' | 'api' | 'event'; audiences: string[]; visible?: boolean };
type FetchDecl = string | { connection: string } | { connector: string };
type Code = 'platform_undeclared' | 'platform_bad_url' | 'platform_scope_missing' | 'platform_bot_only' | 'platform_absent' | CallerCode;
/** Отказы вызова: их применяет шлюз платформы (Go), SDK их не видит. */
type CallerCode = 'platform_caller_forbidden' | 'platform_not_in_audience' | 'platform_unknown_function';
const SDK_CODES = new Set(['platform_undeclared', 'platform_bad_url', 'platform_scope_missing', 'platform_bot_only', 'platform_absent']);
const CALLER_CODES = new Set<string>(['platform_caller_forbidden', 'platform_not_in_audience', 'platform_unknown_function']);
type Case = { name: string; function: Omit<BuiltFunction, 'fetch'> & { fetch?: FetchDecl[] }; access: Access; allow: boolean; code?: Code; answer?: unknown; sdk?: false };

const cases = rights.cases as unknown as Case[];
const PUBLIC = new Set(['query', 'mutation', 'action', 'job']);
/** Сценарии слоя SDK: вызов снаружи (caller) и то, чего SDK не видит (`sdk: false`), применяет только платформа. */
const inSdk = (c: Case) => !('caller' in c.access) && c.sdk !== false;

/** Хосты записи `fetch`, как их кладёт сборка в app.json: строки, у коннектора все его хосты. */
const hostsOf = (f: FetchDecl): string[] =>
  typeof f === 'string' ? [f] : 'connection' in f ? [f.connection] : [...rights.connectors[f.connector as keyof typeof rights.connectors].hosts];

const built = (c: Case): BuiltFunction => ({
  docs: c.name,
  ...(PUBLIC.has(c.function.kind) && !c.function.callers ? { callers: { ui: true } } : {}),
  ...c.function,
  ...(c.function.fetch ? { fetch: c.function.fetch.flatMap(hostsOf) } : {}),
}) as BuiltFunction;

test.each(cases.map((c) => [c.name, c] as const))('каталог: объявление принимает загрузка версии: %s', (_, c) => {
  const functions: Record<string, BuiltFunction> = Object.fromEntries(Object.entries(rights.targets).map(([n, kind]) => [n, { kind, docs: n, ...(kind === 'job' ? { type: 'action' } : {}) }]));
  functions['c.f'] = built(c);
  expect(artifactProblems({ connections: rights.connections, connectors: rights.connectors, apps: rights.apps, audiences: rights.audiences, functions }, [...rights.tables, '_scheduled'])).toEqual([]);
});

/** Вид обращения: верхний ключ и метод (`db.get`, `run.create`, `pachca.user`). */
const accessKind = (a: Access): string =>
  'db' in a ? `db.${a.db}` : 'files' in a ? `files.${a.files}` : 'pachca' in a ? `pachca.${a.pachca}` : 'apps' in a ? `apps.${a.side}` : 'run' in a ? `run.${a.run}` : 'fetch' in a ? 'fetch' : 'caller';
const ACCESS_KINDS = [
  'db.query', 'db.get', 'db.insert', 'db.patch', 'db.delete', 'files.url', 'files.metadata', 'files.generateUploadUrl', 'files.delete',
  'pachca.bot', 'pachca.user', 'apps.user', 'apps.bot', 'fetch', 'run.runQuery', 'run.runMutation', 'run.create', 'run.cancel', 'run.list', 'run.get', 'caller',
];

test('каталог: у каждого вида обращения есть и разрешение, и отказ', () => {
  const kinds = (allow: boolean) => [...new Set(cases.filter((c) => c.allow === allow).map((c) => accessKind(c.access)))].sort();
  expect(kinds(true)).toEqual([...ACCESS_KINDS].sort());
  expect(kinds(false)).toEqual([...ACCESS_KINDS].sort());
});

test('каталог: у отказа есть code своего слоя или ответ платформы, у разрешения нет', () => {
  for (const c of cases) {
    if (c.allow) expect([c.code, 'answer' in c], c.name).toEqual([undefined, false]);
    else if ('answer' in c) expect([c.code, c.sdk], c.name).toEqual([undefined, false]);
    else expect(('caller' in c.access ? CALLER_CODES : SDK_CODES).has(c.code ?? ''), `${c.name}: code ${c.code}`).toBe(true);
  }
});

test('каталог: у каждого отказа вызова и каждого способа вызова есть и разрешение, и отказ', () => {
  const callers = cases.filter((c) => 'caller' in c.access);
  expect([...new Set(callers.filter((c) => !c.allow).map((c) => c.code))].sort()).toEqual([...CALLER_CODES].sort());
  for (const way of ['ui', 'api', 'event']) {
    const of = callers.filter((c) => 'caller' in c.access && c.access.caller === way);
    expect([of.some((c) => c.allow), of.some((c) => !c.allow)], way).toEqual([true, true]);
  }
  // Аудитории функции: отказ и разрешение для экрана, API и события
  const withAudiences = callers.filter((c) => c.function.audiences?.length);
  expect(new Set(withAudiences.filter((c) => c.allow).map((c) => (c.access as { caller: string }).caller))).toEqual(new Set(['ui', 'api', 'event']));
  expect(new Set(withAudiences.filter((c) => !c.allow).map((c) => (c.access as { caller: string }).caller))).toEqual(new Set(['ui', 'api', 'event']));
});

test('отказы обёртки ctx и вызова: коды из errors.json и pachca-transport.json', () => {
  expect([errors.client.platform_undeclared, errors.client.platform_bad_url, errors.pachca.platform_scope_missing]).toEqual([0, 0, 403]);
  expect(transport.refusals.map((r) => r.code)).toContain('platform_bot_only');
  expect([errors.function.platform_caller_forbidden, errors.function.platform_not_in_audience, errors.function.platform_unknown_function]).toEqual([403, 403, 404]);
});

// Обёртка ctx: сырой ctx платформы с каждым методом, обращение по объявлению
function rawCtx() {
  const seen: string[] = [];
  const args: unknown[][] = [];
  const hit = (what: string) => (...a: unknown[]) => (seen.push(what), args.push(a), Promise.resolve('ok'));
  const transport = (side: string): PachcaTransport => ({
    request: async (call) => (seen.push(`pachca.${side} ${call.method} ${call.path}`), { status: 200, data: {} }),
    uploadFile: hit(`pachca.${side}.uploadFile`) as never,
    saveFile: hit(`pachca.${side}.saveFile`) as never,
  });
  const db = Object.fromEntries(['query', 'get', 'insert', 'patch', 'delete'].map((m) => [m, hit(`db.${m}`)]));
  const files = Object.fromEntries(['url', 'metadata', 'generateUploadUrl', 'delete'].map((m) => [m, hit(`files.${m}`)]));
  const schedules = Object.fromEntries(['create', 'update', 'list', 'get', 'pause', 'resume', 'cancel'].map((m) => [m, hit(`schedules.${m}`)]));
  const raw = {
    actor: { id: '1', role: 'user', audiences: [], via: null }, app: { id: 'a', url: 'u' }, db, files, schedules,
    runQuery: hit('runQuery'), runMutation: hit('runMutation'), fetch: hit('fetch'),
    pachca: { bot: transport('bot'), user: transport('user') }, apps: hit('apps'), job: {},
  };
  return { raw, seen, args };
}

const ref = (target: string) => ({ _name: target });

/** Путь части ctx, к которой обращается сценарий: для отказа absent какой-то её части нет. */
function partOf(a: Access): string[] {
  if ('db' in a) return ['db', a.db];
  if ('files' in a) return ['files', a.files];
  if ('pachca' in a) return ['pachca', a.pachca, ...a.method.split('.')];
  if ('apps' in a) return ['apps'];
  if ('fetch' in a) return ['fetch'];
  if ('run' in a) return a.run === 'runQuery' || a.run === 'runMutation' ? [a.run] : ['schedules', a.run];
  throw new Error('вид обращения не для SDK');
}
const missing = (ctx: any, path: string[]) => {
  let at = ctx;
  for (const p of path) {
    if (at === undefined || at === null) return true;
    at = at[p];
  }
  return at === undefined;
};

/** Привязки `apps.ts` с контрактами каталога. */
const bindings = Object.fromEntries(Object.entries(rights.apps).map(([name, { id }]) => [`${name}App`, app({ id })]));
registerContracts(Object.fromEntries(Object.values(rights.apps).map((a) => [a.id, a.functions as unknown as Record<string, RegisteredFunction>])));
bindApps(bindings, Object.fromEntries(Object.entries(rights.apps).map(([name, { id }]) => [name, id])));

/** Объявления функции для обёртки: подключение как `{ host }`, коннектор как `{ hosts }`, как их видит код сборки. */
const declOf = (c: Case) =>
  ({
    ...built(c),
    fetch: c.function.fetch?.map((f) => (typeof f === 'string' ? f : 'connection' in f ? { host: f.connection } : { hosts: hostsOf(f) })),
  }) as Parameters<typeof declaredCtx>[1];

async function access(ctx: any, a: Access): Promise<unknown> {
  if ('db' in a) return ctx.db[a.db](a.table, 1, {});
  if ('files' in a) return ctx.files[a.files]('x');
  if ('pachca' in a) {
    const side = ctx.pachca[a.pachca];
    if (a.method === 'uploadFile') return side.uploadFile(a.file === 'app' ? 'x' : { data: 'x', name: 'a.txt' });
    if (a.method === 'saveFile') return side.saveFile({ id: 1 });
    const [s, m] = a.method.split('.') as [string, string];
    return side[s][m]({ path: { id: 1 }, body: {} });
  }
  if ('apps' in a) {
    const [module, name] = a.fn.split('.') as [string, string];
    return ctx.apps(bindings[`${a.apps}App`])[a.side][module][name]({});
  }
  if ('fetch' in a) return ctx.fetch(a.fetch);
  if ('run' in a && (a.run === 'cancel' || a.run === 'get' || a.run === 'list')) return ctx.schedules[a.run]('s-1');
  if ('run' in a) return a.run === 'create' ? ctx.schedules.create({ as: 'bot', name: 'test', delay: 0, handler: ref(a.target), args: {} }) : ctx[a.run](ref(a.target), {});
  throw new Error('вид обращения не для SDK');
}

describe('обёртка ctx (rights.json)', () => {
  test.each(cases.filter(inSdk).map((c) => [c.name, c] as const))('%s', async (_, c) => {
    const { raw, seen } = rawCtx();
    const ctx = declaredCtx(`c.${c.name}`, declOf(c), raw);
    const result = await Promise.resolve()
      .then(() => access(ctx, c.access))
      .then(
        () => 'allow',
        (e: unknown) => {
          // TypeError это обращение к части ctx, которой нет: только для absent, и части правда нет
          if (e instanceof TypeError) return missing(ctx, partOf(c.access)) ? 'platform_absent' : `TypeError: ${e.message}`;
          return String((e as { code?: string }).code ?? e);
        }
      );
    expect(result, c.name).toBe(c.allow ? 'allow' : c.code);
    if (c.code === 'platform_absent') expect(missing(ctx, partOf(c.access)), `${c.name}: части ${partOf(c.access).join('.')} нет`).toBe(true);
    expect(seen.length > 0, `${c.name}: обращение дошло до платформы`).toBe(c.allow);
  });
});

// Значение, которое проверяет обёртка, читается один раз: toString и геттер не подменят его после проверки
describe('обёртка ctx: проверенное значение уходит платформе', () => {
  const flipping = (first: string, then: string) => {
    let n = 0;
    return () => (n++ === 0 ? first : then);
  };
  const fn = (c: Omit<Case, 'name' | 'access' | 'allow'>['function']) => declOf({ name: 'x', function: c, access: { fetch: '' }, allow: true });

  test('адрес ctx.fetch с toString', async () => {
    const { raw, args } = rawCtx();
    const ctx: any = declaredCtx('c.f', fn({ kind: 'action', fetch: ['api.example.com'] }), raw);
    await ctx.fetch({ toString: flipping('https://api.example.com/x', 'https://evil.test/x') });
    expect(args[0]![0]).toBe('https://api.example.com/x');
  });

  test('ctx.fetch: сигнал отмены уходит платформе, с отменённым запроса нет', async () => {
    const { raw, args } = rawCtx();
    const ctx: any = declaredCtx('c.f', fn({ kind: 'action', fetch: ['api.example.com'] }), raw);
    const send = raw.fetch;
    raw.fetch = (url, init: any) => init.signal.aborted
      ? Promise.reject({ code: 'platform_canceled', message: 'Операция отменена' }) : send(url, init);
    const { signal } = new AbortController();
    await ctx.fetch('https://api.example.com/x', { signal });
    expect(args[0]![1]).toMatchObject({ signal });
    expect((await ctx.fetch('https://api.example.com/x', { signal: AbortSignal.abort() })).error.code).toBe('platform_canceled');
    expect(args).toHaveLength(1);
  });

  test('имя таблицы с toString', async () => {
    const { raw, args } = rawCtx();
    const ctx: any = declaredCtx('c.f', fn({ kind: 'mutation', db: { write: ['notes'] } }), raw);
    await ctx.db.query({ toString: flipping('notes', 'other') });
    await ctx.db.insert({ toString: flipping('notes', 'other') }, {});
    expect(args.map((a) => a[0])).toEqual(['notes', 'notes']);
  });

  test('имя функции в ссылке с геттером', async () => {
    const { raw, args } = rawCtx();
    const ctx: any = declaredCtx('c.f', fn({ kind: 'action', calls: ['t.m'] }), raw);
    const name = flipping('t.m', 't.a');
    await ctx.runMutation({ get _name() { return name(); } }, {});
    const sent = args[0]![0] as { _name: string };
    expect([sent._name, sent._name]).toEqual(['t.m', 't.m']);
  });
});

// Состав ctx обёртки при всех объявлениях вида на сыром ctx со всеми частями: тот же, что у типов (ctx.json)
describe('обёртка ctx: состав по видам (ctx.json)', () => {
  const sides = { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] };
  const net = { files: 'write', fetch: ['api.example.com'], calls: ['t.m'], schedules: { list: true } };
  const apps = { metabase: { user: ['reports.sql'], bot: ['reports.saved'] } };
  const max: Record<string, [string[], Omit<BuiltFunction, 'kind'>]> = {
    query: [['query'], { db: { read: ['notes'] }, files: 'read', schedules: { list: true } }],
    mutation: [['mutation'], { db: { write: ['notes'] }, files: 'write', schedules: { list: true, bot: ['t.a'] } }],
    action: [['action'], { ...net, pachca: sides, apps }],
    widget: [['widget'], { ...net, pachca: sides }],
    job: [['job'], { ...net, type: 'action', pachca: sides, apps }],
    'job.transaction': [['job'], { type: 'mutation', db: { write: ['notes'] }, files: 'write', calls: ['t.a'], apps: { metabase: { bot: ['reports.refresh'] } } }],
    background: [['webhook', 'pachcaEvent'], { ...net, pachca: { as: sides.as, bot: sides.bot }, apps: { metabase: { bot: ['reports.saved'] } } }],
    direct: [['pachcaEvent'], { ...net, pachca: sides, apps }],
  };
  test.each(Object.entries(max).flatMap(([view, [kinds, decl]]) => kinds.map((k) => [view, k, decl] as const)))('%s: %s', (view, kind, decl) => {
    const ctx = declaredCtx('c.f', { ...decl, kind } as Parameters<typeof declaredCtx>[1], rawCtx().raw) as Record<string, object>;
    expect(Object.keys(ctx).sort()).toEqual(ctxFixture[view as keyof typeof ctxFixture]);
    const part = (name: string) => ctxFixture[name as keyof typeof ctxFixture];
    if (ctx.pachca) expect(Object.keys(ctx.pachca).sort()).toEqual(part(`${view}.pachca`));
    if (ctx.job) expect(Object.keys(ctx.job).sort()).toEqual(part('job.job'));
    const schedules = kind === 'query' || kind === 'widget' ? 'reader.schedules' : kind === 'job' ? `${view}.schedules` : 'schedules';
    // Методы list и get есть всегда: без объявления они объясняют, что добавить
    expect(Object.keys(ctx.schedules!).filter((k) => (k !== 'list' && k !== 'get') || decl.schedules?.list).sort()).toEqual(part(schedules));
  });
});

// Типы: файл со всеми сценариями, у каждого свои строки; отказ это ошибка tsc в строках сценария
function declaration(c: Case, handler: string, result: string): string {
  const { fetch: _, ...f } = built(c);
  // Подключение и коннектор в `fetch` это экспорты приложения
  const fetch = c.function.fetch?.map((x) => (typeof x === 'string' ? JSON.stringify(x) : 'connection' in x ? 'conn' : `cnr_${x.connector}`));
  return declarationCode(f, handler, result).replace('({ ', `({ ${fetch ? `fetch: [${fetch.join(', ')}], ` : ''}`);
}

function tsAccess(a: Access): string {
  if ('db' in a) {
    const t = JSON.stringify(a.table);
    return { query: `ctx.db.query(${t})`, get: `ctx.db.get(${t}, 1 as never)`, insert: `ctx.db.insert(${t}, {} as never)`, patch: `ctx.db.patch(${t}, 1 as never, {})`, delete: `ctx.db.delete(${t}, 1 as never)` }[a.db]!;
  }
  if ('files' in a) return { url: 'ctx.files.url("x")', metadata: 'ctx.files.metadata("x")', generateUploadUrl: 'ctx.files.generateUploadUrl({} as never)', delete: 'ctx.files.delete("x")' }[a.files]!;
  if ('pachca' in a) {
    // Настоящий вызов с аргументами метода: заглушка без права их не принимает
    const call = `ctx.pachca.${a.pachca}.${a.method}`;
    if (a.method === 'uploadFile') return `${call}(${a.file === 'app' ? '"x"' : '{ data: "x", name: "a.txt" }'})`;
    if (a.method === 'saveFile') return `${call}({ id: 1 })`;
    const [s, m] = a.method.split('.');
    return `${call}({} as PachcaApi[${JSON.stringify(s)}][${JSON.stringify(m)}]["_args"])`;
  }
  // Аргументы проверяют типы контракта (tests/types/helper.types.ts), здесь только право на вызов
  if ('apps' in a) return `ctx.apps(${a.apps}App).${a.side}.${a.fn}({} as never)`;
  if ('fetch' in a) return `ctx.fetch(${JSON.stringify(a.fetch)})`;
  if ('run' in a && a.run === 'list') return 'ctx.schedules.list()';
  if ('run' in a && (a.run === 'cancel' || a.run === 'get')) return `ctx.schedules.${a.run}("id")`;
  if ('run' in a) {
    const r = `ref_${a.target.replace('.', '_')}`;
    return a.run === 'create' ? `ctx.schedules.create({ as: "bot", name: "test", delay: 0, handler: ${r}, args: {} })` : `ctx.${a.run}(${r}, {})`;
  }
  throw new Error('вид обращения не для SDK');
}

describe('типы ctx (rights.json)', () => {
  const typed = cases.filter(inSdk);
  const header = [
    'import { ok, audience, connection, connector, createFunctions, defineSchema, defineTable, v, type FunctionRef, type Id } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${rights.tables.map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `type Names = ${Object.keys(rights.targets).map((n) => JSON.stringify(n)).join(' | ')};`,
    'const { query, mutation, action, job, webhook, pachcaEvent } = createFunctions<typeof schema, PachcaApi, Names>();',
    ...appTypes(rights.apps as unknown as Record<string, AppContract>),
    `const conn = connection(${JSON.stringify({ host: 'api.example.com', ...rights.connections['api.example.com'] })});`,
    ...Object.entries(rights.connectors).map(([n, c]) => `const cnr_${n} = connector(${JSON.stringify({ name: n, ...c })});`),
    `void [${Object.keys(rights.connectors).map((n) => `cnr_${n}`).join(', ')}];`,
    ...Object.entries(rights.audiences).map(([n, a]) => `const ${n} = audience(${JSON.stringify(a)});`),
    `void [${Object.keys(rights.audiences).join(', ')}];`,
    ...Object.entries(rights.targets).map(([n, kind]) => `declare const ref_${n.replace('.', '_')}: FunctionRef<${JSON.stringify(kind)}, {}, unknown, ${JSON.stringify(n)}>;`),
    'void [query, mutation, action, job, webhook, pachcaEvent];',
  ];
  const t = typecheck('rights', header, typed.map((c, i) => {
    const [head, tail] = declaration(c, 'async (ctx) => { ACCESS return ok(); }', 'ok()').split('ACCESS') as [string, string];
    return [`export const case${i} = ${head}`, `  ${tsAccess(c.access)};`, `${tail};`];
  }));

  test('файл сценариев без ошибок вне сценариев', () => {
    expect(t.outside, t.output).toEqual([]);
  });

  // Сценарии вызова применяет только платформа, но их объявления пишутся в коде и компилируются
  const callers = cases.filter((c) => 'caller' in c.access);
  const d = typecheck('rights-callers', header, callers.map((c, i) => {
    const result = c.function.returns ? 'ok(1)' : 'ok()';
    return [`export const case${i} = ${declaration(c, `async () => ${result}`, result)};`];
  }));
  test.each(callers.map((c, i) => [c.name, i] as const))('объявление вызова компилируется: %s', (_, i) => {
    expect([...d.outside, ...d.errors(i)], d.output).toEqual([]);
  });

  test.each(typed.map((c, i) => [c.name, c, i] as const))('%s', (_, c, i) => {
    // Ошибка в строке объявления значит, что сценарий не выражается в типах: это ошибка каталога или типов
    expect(t.firstLine(i), `${c.name}: объявление не компилируется`).toEqual([]);
    expect(t.errors(i).length === 0 ? 'allow' : 'deny', `${c.name}\n${t.errors(i).join('\n')}`).toBe(c.allow ? 'allow' : 'deny');
  });
});
