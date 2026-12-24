// Гарантии прав (contract/rights.json) на двух слоях SDK: типы (обращение без права не компилируется) и обёртка ctx
// в сборке (отказ с кодом из поля code сценария). Платформа проверяет тот же каталог своими слоями.
import { describe, expect, test } from 'vitest';
import ctxFixture from '../contract/ctx.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import transport from '../contract/pachca-transport.json' with { type: 'json' };
import rights from '../contract/rights.json' with { type: 'json' };
import { declaredCtx, type PachcaTransport } from '../src/client.ts';
import { artifactProblems, type BuiltFunction } from '../src/app.ts';
import { contractTypes, type AppContract } from '../src/build/apps.ts';
import { typecheck } from './tsc.ts';

type Access =
  | { db: string; table: string }
  | { files: string }
  | { pachca: 'bot' | 'user'; method: string; file?: 'app' }
  | { apps: string; side: 'user' | 'bot'; fn: string }
  | { fetch: string }
  | { run: 'runQuery' | 'runMutation' | 'runAfter' | 'runAt' | 'cancel' | 'create' | 'manage'; target: string }
  | { caller: 'ui' | 'api' | 'event'; audiences: string[]; visible?: boolean };
type FetchDecl = string | { connection: string } | { connector: string };
type Code = 'undeclared' | 'bad_url' | 'scope_missing' | 'bot_only' | 'absent' | CallerCode;
/** Отказы вызова: их применяет шлюз платформы (Go), SDK их не видит. */
type CallerCode = 'caller_forbidden' | 'not_in_audience' | 'unknown_function';
const SDK_CODES = new Set(['undeclared', 'bad_url', 'scope_missing', 'bot_only', 'absent']);
const CALLER_CODES = new Set<string>(['caller_forbidden', 'not_in_audience', 'unknown_function']);
type Case = { name: string; function: Omit<BuiltFunction, 'fetch'> & { fetch?: FetchDecl[] }; access: Access; allow: boolean; code?: Code; sdk?: false };

const cases = rights.cases as unknown as Case[];
const PUBLIC = new Set(['query', 'mutation', 'action', 'job']);
const REF_KIND: Record<string, string> = { internalQuery: 'query', internalMutation: 'mutation', internalAction: 'action', job: 'job' };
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
  const functions: Record<string, BuiltFunction> = Object.fromEntries(Object.entries(rights.targets).map(([n, kind]) => [n, { kind, docs: n, ...(PUBLIC.has(kind) ? { callers: { ui: true } } : {}) }]));
  // queue рядом с calls кладёт сборка
  functions['c.f'] = { ...built(c), ...(c.function.calls ? { queue: { bot: [], user: [] } } : {}) };
  expect(artifactProblems({ connections: rights.connections, connectors: rights.connectors, apps: rights.apps, audiences: rights.audiences, functions }, [...rights.tables, '_scheduled', '_schedules'])).toEqual([]);
});

/** Вид обращения: верхний ключ и метод (`db.get`, `run.runAt`, `pachca.user`). */
const accessKind = (a: Access): string =>
  'db' in a ? `db.${a.db}` : 'files' in a ? `files.${a.files}` : 'pachca' in a ? `pachca.${a.pachca}` : 'apps' in a ? `apps.${a.side}` : 'run' in a ? `run.${a.run}` : 'fetch' in a ? 'fetch' : 'caller';
const ACCESS_KINDS = [
  'db.query', 'db.get', 'db.insert', 'db.patch', 'db.delete', 'files.url', 'files.metadata', 'files.generateUploadUrl', 'files.delete',
  'pachca.bot', 'pachca.user', 'apps.user', 'apps.bot', 'fetch', 'run.runQuery', 'run.runMutation', 'run.runAfter', 'run.runAt', 'run.cancel', 'run.create', 'run.manage', 'caller',
];

test('каталог: у каждого вида обращения есть и разрешение, и отказ', () => {
  const kinds = (allow: boolean) => [...new Set(cases.filter((c) => c.allow === allow).map((c) => accessKind(c.access)))].sort();
  expect(kinds(true)).toEqual([...ACCESS_KINDS].sort());
  expect(kinds(false)).toEqual([...ACCESS_KINDS].sort());
});

test('каталог: у отказа есть code своего слоя, у разрешения нет', () => {
  for (const c of cases) {
    if (c.allow) expect(c.code, c.name).toBeUndefined();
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
  expect([errors.client.undeclared, errors.client.bad_url, errors.pachca.scope_missing]).toEqual([0, 0, 403]);
  expect(transport.refusals.map((r) => r.code)).toContain('bot_only');
  expect([errors.function.caller_forbidden, errors.function.not_in_audience, errors.function.unknown_function]).toEqual([403, 403, 404]);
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
  const scheduler = Object.fromEntries(['runAfter', 'runAt', 'cancel', 'create', 'update', 'pause', 'resume', 'remove'].map((m) => [m, hit(`scheduler.${m}`)]));
  const raw = {
    actor: { id: '1', role: 'user', audiences: [], via: null }, app: { id: 'a', url: 'u' }, db, files, scheduler,
    runQuery: hit('runQuery'), runMutation: hit('runMutation'), fetch: hit('fetch'),
    pachca: { bot: transport('bot'), user: transport('user') }, apps: hit('apps'),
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
  // Расписанием по номеру управляют четыре метода с одним правом, сценарий идёт через pause, остальные в client.test.ts
  if ('run' in a) return a.run === 'runQuery' || a.run === 'runMutation' ? [a.run] : ['scheduler', a.run === 'manage' ? 'pause' : a.run];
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
    return ctx.apps({ kind: 'app', name: a.apps })[a.side][module][name]({});
  }
  if ('fetch' in a) return ctx.fetch(a.fetch);
  if ('run' in a && a.run === 'cancel') return ctx.scheduler.cancel(1);
  if ('run' in a && a.run === 'create') return ctx.scheduler.create({ name: 's', as: 'bot', run: ref(a.target), args: {}, every: { minutes: 5 } });
  if ('run' in a && a.run === 'manage') return ctx.scheduler.pause(1);
  if ('run' in a) return a.run === 'runAfter' || a.run === 'runAt' ? ctx.scheduler[a.run](0, ref(a.target), {}) : ctx[a.run](ref(a.target), {});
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
          if (e instanceof TypeError) return missing(ctx, partOf(c.access)) ? 'absent' : `TypeError: ${e.message}`;
          return String((e as { code?: string }).code ?? e);
        }
      );
    expect(result, c.name).toBe(c.allow ? 'allow' : c.code);
    if (c.code === 'absent') expect(missing(ctx, partOf(c.access)), `${c.name}: части ${partOf(c.access).join('.')} нет`).toBe(true);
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

  test('ctx.fetch отдаёт параметры и ответ платформы как есть: signal и поток тела не теряются', async () => {
    const res = new Response('ok');
    const seen: unknown[] = [];
    const raw = { fetch: async (...args: unknown[]) => (seen.push(...args), res) };
    const ctx: any = declaredCtx('c.f', fn({ kind: 'action', fetch: ['api.example.com'] }), raw);
    const init = { method: 'POST', signal: AbortSignal.timeout(1000) };
    expect(await ctx.fetch('https://api.example.com/x', init)).toBe(res);
    expect(seen).toEqual(['https://api.example.com/x', init]);
    expect((seen[1] as typeof init).signal).toBe(init.signal);
  });

  test('адрес ctx.fetch с toString', async () => {
    const { raw, args } = rawCtx();
    const ctx: any = declaredCtx('c.f', fn({ kind: 'action', fetch: ['api.example.com'] }), raw);
    await ctx.fetch({ toString: flipping('https://api.example.com/x', 'https://evil.test/x') });
    expect(args[0]![0]).toBe('https://api.example.com/x');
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
  const max: Record<string, [string[], BuiltFunction]> = {
    query: [['query', 'internalQuery'], { kind: '', db: { read: ['notes'] }, files: 'read' }],
    mutation: [['mutation', 'internalMutation'], { kind: '', db: { write: ['notes'] }, files: 'write', calls: ['t.a'] }],
    action: [['action'], { kind: '', files: 'write', pachca: { bot: ['chats:read'], user: ['chats:read'] }, apps: { metabase: { user: ['reports.sql'] } }, fetch: ['api.example.com'], calls: ['t.m'] }],
    widget: [['widget'], { kind: '', files: 'write', pachca: { bot: ['chats:read'], user: ['chats:read'] }, fetch: ['api.example.com'], calls: ['t.m'] }],
    background: [['internalAction', 'job', 'webhook', 'pachcaEvent'], { kind: '', files: 'write', pachca: { bot: ['chats:read'] }, apps: { metabase: { bot: ['reports.saved'] } }, fetch: ['api.example.com'], calls: ['t.m'] }],
  };
  test.each(Object.entries(max).flatMap(([view, [kinds, decl]]) => kinds.map((k) => [view, k, decl] as const)))('%s: %s', (view, kind, decl) => {
    const ctx = declaredCtx('c.f', { ...decl, kind } as Parameters<typeof declaredCtx>[1], rawCtx().raw);
    expect(Object.keys(ctx).sort()).toEqual(ctxFixture[view as keyof typeof ctxFixture]);
    if (ctx.pachca) expect(Object.keys(ctx.pachca).sort()).toEqual(ctxFixture[`${view}.pachca` as keyof typeof ctxFixture]);
  });
  test.each(['internalAction', 'job'])('%s от имени сотрудника: обе стороны Пачки', (kind) => {
    const ctx = declaredCtx('c.f', { kind, pachca: { bot: ['chats:read'], user: ['chats:read'] } } as Parameters<typeof declaredCtx>[1], rawCtx().raw);
    expect(Object.keys(ctx.pachca!).sort()).toEqual(ctxFixture['personal.pachca']);
  });
});

// Типы: файл со всеми сценариями, у каждого свои строки; отказ это ошибка tsc в строках сценария
function tsDecl(c: Case): string {
  const { webhook, ...f } = built(c);
  // Настройки вебхука в коде лежат прямо в объявлении, тип события это первый аргумент pachcaEvent
  const parts = Object.entries({ ...f, ...webhook })
    .filter(([k]) => k !== 'kind' && k !== 'fetch' && k !== 'event' && k !== 'audiences' && k !== 'returns')
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  // Аудитории в коде это экспорты audience(), returns это значение v
  if (c.function.audiences) parts.push(`audiences: [${c.function.audiences.join(', ')}]`);
  if (c.function.returns) parts.push('returns: v.number()');
  if (c.function.fetch) parts.push(`fetch: [${c.function.fetch.map((x) => (typeof x === 'string' ? JSON.stringify(x) : 'connection' in x ? 'conn' : `cnr_${x.connector}`)).join(', ')}]`);
  return parts.join(', ');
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
  if ('apps' in a) return `ctx.apps(${a.apps}).${a.side}.${a.fn}({} as never)`;
  if ('fetch' in a) return `ctx.fetch(${JSON.stringify(a.fetch)})`;
  if ('run' in a && a.run === 'cancel') return 'ctx.scheduler.cancel(1 as Id<"_scheduled">)';
  if ('run' in a && a.run === 'manage') return 'ctx.scheduler.pause(1 as Id<"_schedules">)';
  if ('run' in a) {
    const r = `ref_${a.target.replace('.', '_')}`;
    if (a.run === 'create') return `ctx.scheduler.create({ name: "s", as: "bot", run: ${r}, args: {}, every: { minutes: 5 } })`;
    return a.run === 'runAfter' || a.run === 'runAt' ? `ctx.scheduler.${a.run}(0, ${r}, {})` : `ctx.${a.run}(${r}, {})`;
  }
  throw new Error('вид обращения не для SDK');
}

describe('типы ctx (rights.json)', () => {
  const typed = cases.filter(inSdk);
  const header = [
    'import { audience, connection, connector, createFunctions, defineSchema, defineTable, v, type FunctionRef, type Id } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${rights.tables.map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `type Names = ${Object.keys(rights.targets).map((n) => JSON.stringify(n)).join(' | ')};`,
    'const { query, mutation, action, internalQuery, internalMutation, internalAction, job, webhook, pachcaEvent } = createFunctions<typeof schema, PachcaApi, Names, Apps>();',
    ...contractTypes({ valid: rights.apps as unknown as Record<string, AppContract>, broken: {} }).trimEnd().split('\n'),
    `const conn = connection(${JSON.stringify({ host: 'api.example.com', ...rights.connections['api.example.com'] })});`,
    ...Object.entries(rights.connectors).map(([n, c]) => `const cnr_${n} = connector(${JSON.stringify({ name: n, ...c })});`),
    `void [${Object.keys(rights.connectors).map((n) => `cnr_${n}`).join(', ')}];`,
    ...Object.entries(rights.audiences).map(([n, a]) => `const ${n} = audience(${JSON.stringify(a)});`),
    `void [${Object.keys(rights.audiences).join(', ')}];`,
    ...Object.entries(rights.targets).map(([n, kind]) => `declare const ref_${n.replace('.', '_')}: FunctionRef<${JSON.stringify(REF_KIND[kind])}, {}, unknown, ${JSON.stringify(n)}, false>;`),
    'void [query, mutation, action, internalQuery, internalMutation, internalAction, job, webhook, pachcaEvent];',
  ];
  const open = (c: Case) =>
    c.function.kind === 'pachcaEvent' ? `pachcaEvent(${JSON.stringify(c.function.event)}, { ${tsDecl(c)},` : `${c.function.kind}({ ${tsDecl(c)},${c.function.kind === 'webhook' ? '' : ' args: {},'}`;
  const t = typecheck('rights', header, typed.map((c, i) => [
    `export const case${i} = ${open(c)}`,
    `  handler: async (ctx) => { ${tsAccess(c.access)}; },`,
    '});',
  ]));

  test('файл сценариев без ошибок вне сценариев', () => {
    expect(t.outside, t.output).toEqual([]);
  });

  // Сценарии вызова применяет только платформа, но их объявления пишутся в коде и компилируются
  const callers = cases.filter((c) => 'caller' in c.access);
  const d = typecheck('rights-callers', header, callers.map((c, i) => [
    `export const case${i} = ${open(c)}`,
    `  handler: async () => ${c.function.returns ? '1' : '{}'},`,
    '});',
  ]));
  test.each(callers.map((c, i) => [c.name, i] as const))('объявление вызова компилируется: %s', (_, i) => {
    expect([...d.outside, ...d.errors(i)], d.output).toEqual([]);
  });

  test.each(typed.map((c, i) => [c.name, c, i] as const))('%s', (_, c, i) => {
    // Ошибка в строке объявления значит, что сценарий не выражается в типах: это ошибка каталога или типов
    expect(t.firstLine(i), `${c.name}: объявление не компилируется`).toEqual([]);
    expect(t.errors(i).length === 0 ? 'allow' : 'deny', `${c.name}\n${t.errors(i).join('\n')}`).toBe(c.allow ? 'allow' : 'deny');
  });
});
