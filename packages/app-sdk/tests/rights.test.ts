// Гарантии прав (contract/rights.json) на двух слоях SDK: типы (обращение без права не компилируется) и обёртка ctx
// в сборке (отказ undeclared или bad_url). Платформа проверяет тот же каталог своими слоями.
import { describe, expect, test } from 'vitest';
import errors from '../contract/errors.json' with { type: 'json' };
import rights from '../contract/rights.json' with { type: 'json' };
import { declaredCtx, type PachcaTransport } from '../src/client.ts';
import { artifactProblems, type BuiltFunction } from '../src/manifest.ts';
import { typecheck } from './tsc.ts';

type Access =
  | { db: string; table: string }
  | { files: string }
  | { pachca: 'bot' | 'user'; method: string }
  | { fetch: string }
  | { run: 'runQuery' | 'runMutation' | 'runAfter' | 'runAt' | 'cancel'; target: string }
  | { caller: string; role: string };
type FetchDecl = string | { connection: string };
type Case = { name: string; function: Omit<BuiltFunction, 'fetch'> & { fetch?: FetchDecl[] }; access: Access; allow: boolean };

const cases = rights.cases as unknown as Case[];
const PUBLIC = new Set(['query', 'mutation', 'action', 'job']);
const REF_KIND: Record<string, string> = { internalQuery: 'query', internalMutation: 'mutation', internalAction: 'action', job: 'job' };
/** Слой SDK, который проверяет вид обращения. Вызов снаружи (caller) применяет только шлюз платформы. */
const inSdk = (a: Access) => !('caller' in a);

const built = (c: Case): BuiltFunction => ({
  docs: c.name,
  ...(PUBLIC.has(c.function.kind) && !c.function.callers ? { callers: { iframe: true } } : {}),
  ...c.function,
  ...(c.function.fetch ? { fetch: c.function.fetch.map((f) => (typeof f === 'string' ? f : f.connection)) } : {}),
}) as BuiltFunction;

test('каталог: каждое объявление принимает загрузка версии', () => {
  const functions: Record<string, BuiltFunction> = Object.fromEntries(Object.entries(rights.targets).map(([n, kind]) => [n, { kind, docs: n, ...(PUBLIC.has(kind) ? { callers: { iframe: true } } : {}) }]));
  cases.forEach((c, i) => (functions[`c.f${i}`] = built(c)));
  expect(artifactProblems({ connections: rights.connections }, functions, [...rights.tables, '_scheduled'])).toEqual([]);
});

test('каталог: у каждого вида обращения есть и разрешение, и отказ', () => {
  const kinds = (allow: boolean) => new Set(cases.filter((c) => c.allow === allow).map((c) => Object.keys(c.access)[0]));
  expect([...kinds(true)].sort()).toEqual([...kinds(false)].sort());
});

test('отказы обёртки ctx: коды из errors.json', () => {
  expect([errors.client.undeclared, errors.client.bad_url, errors.pachca.scope_missing]).toEqual([0, 0, 403]);
});

// Обёртка ctx: сырой ctx платформы с каждым методом, обращение по объявлению
function rawCtx() {
  const seen: string[] = [];
  const hit = (what: string) => (..._: unknown[]) => (seen.push(what), Promise.resolve('ok'));
  const transport = (side: string): PachcaTransport => ({
    request: async (call) => (seen.push(`pachca.${side} ${call.method} ${call.path}`), { status: 200, data: {} }),
    uploadFile: hit(`pachca.${side}.uploadFile`) as never,
    saveFile: hit(`pachca.${side}.saveFile`) as never,
  });
  const db = Object.fromEntries(['query', 'get', 'insert', 'patch', 'delete'].map((m) => [m, hit(`db.${m}`)]));
  const files = Object.fromEntries(['url', 'metadata', 'generateUploadUrl', 'delete'].map((m) => [m, hit(`files.${m}`)]));
  const scheduler = Object.fromEntries(['runAfter', 'runAt', 'cancel'].map((m) => [m, hit(`scheduler.${m}`)]));
  const raw = {
    actor: { id: '1', role: 'user' }, app: { id: 'a', url: 'u' }, db, files, scheduler,
    runQuery: hit('runQuery'), runMutation: hit('runMutation'), fetch: hit('fetch'),
    pachca: { bot: transport('bot'), user: transport('user') },
  };
  return { raw, seen };
}

const ref = (target: string) => ({ _name: target });

async function access(ctx: any, a: Access): Promise<unknown> {
  if ('db' in a) return ctx.db[a.db](a.table, 1, {});
  if ('files' in a) return ctx.files[a.files]('x');
  if ('pachca' in a) {
    const side = ctx.pachca[a.pachca];
    if (a.method === 'uploadFile' || a.method === 'saveFile') return side[a.method]('x');
    const [s, m] = a.method.split('.') as [string, string];
    return side[s][m]({ path: { id: 1 }, body: {} });
  }
  if ('fetch' in a) return ctx.fetch(a.fetch);
  if ('run' in a && a.run === 'cancel') return ctx.scheduler.cancel(1);
  if ('run' in a) return a.run === 'runAfter' || a.run === 'runAt' ? ctx.scheduler[a.run](0, ref(a.target), {}) : ctx[a.run](ref(a.target), {});
  throw new Error('вид обращения не для SDK');
}

describe('обёртка ctx (rights.json)', () => {
  test.each(cases.filter((c) => inSdk(c.access)).map((c) => [c.name, c] as const))('%s', async (_, c) => {
    const { raw, seen } = rawCtx();
    const fn = built(c);
    const decl = { ...fn, fetch: c.function.fetch?.map((f) => (typeof f === 'string' ? f : { host: f.connection })) };
    const result = await Promise.resolve()
      .then(() => access(declaredCtx(`c.${c.name}`, decl as Parameters<typeof declaredCtx>[1], raw), c.access))
      .then(
        () => 'allow',
        (e: unknown) => {
          const code = (e as { code?: string }).code;
          // Отсутствующая часть ctx (нет db, pachca.user…) это TypeError обращения к undefined: части в ctx нет
          if (code === 'undeclared' || code === 'bad_url' || code === 'scope_missing' || code === 'bot_only' || e instanceof TypeError) return 'deny';
          throw e;
        }
      );
    expect(result, c.name).toBe(c.allow ? 'allow' : 'deny');
    expect(seen.length > 0, `${c.name}: обращение дошло до платформы`).toBe(c.allow);
  });
});

// Типы: файл со всеми сценариями, у каждого свои строки; отказ это ошибка tsc в строках сценария
function tsDecl(c: Case): string {
  const f = built(c);
  const parts = Object.entries(f)
    .filter(([k]) => k !== 'kind' && k !== 'fetch')
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  if (c.function.fetch) parts.push(`fetch: [${c.function.fetch.map((x) => (typeof x === 'string' ? JSON.stringify(x) : 'conn')).join(', ')}]`);
  return parts.join(', ');
}

function tsAccess(a: Access): string {
  if ('db' in a) {
    const t = JSON.stringify(a.table);
    return { query: `ctx.db.query(${t})`, get: `ctx.db.get(${t}, 1 as never)`, insert: `ctx.db.insert(${t}, {} as never)`, patch: `ctx.db.patch(${t}, 1 as never, {})`, delete: `ctx.db.delete(${t}, 1 as never)` }[a.db]!;
  }
  if ('files' in a) return { url: 'ctx.files.url("x")', metadata: 'ctx.files.metadata("x")', generateUploadUrl: 'ctx.files.generateUploadUrl({} as never)', delete: 'ctx.files.delete("x")' }[a.files]!;
  if ('pachca' in a) return `{ const m = ctx.pachca.${a.pachca}.${a.method}; const ok: Callable<typeof m> = true; void ok; }`;
  if ('fetch' in a) return `ctx.fetch(${JSON.stringify(a.fetch)})`;
  if ('run' in a && a.run === 'cancel') return 'ctx.scheduler.cancel(1 as never)';
  if ('run' in a) {
    const r = `ref_${a.target.replace('.', '_')}`;
    return a.run === 'runAfter' || a.run === 'runAt' ? `ctx.scheduler.${a.run}(0, ${r}, {})` : `ctx.${a.run}(${r}, {})`;
  }
  throw new Error('вид обращения не для SDK');
}

describe('типы ctx (rights.json)', () => {
  const typed = cases.filter((c) => inSdk(c.access));
  const header = [
    'import { connection, createFunctions, defineSchema, defineTable, v, type FunctionRef } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${rights.tables.map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `type Names = ${Object.keys(rights.targets).map((n) => JSON.stringify(n)).join(' | ')};`,
    'const { query, mutation, action, internalQuery, internalMutation, internalAction, job } = createFunctions<typeof schema, PachcaApi, Names>();',
    `const conn = connection(${JSON.stringify({ host: 'api.example.com', ...rights.connections['api.example.com'] })});`,
    'type Callable<F> = F extends (...a: any[]) => infer R ? ([R] extends [never] ? false : true) : false;',
    ...Object.entries(rights.targets).map(([n, kind]) => `declare const ref_${n.replace('.', '_')}: FunctionRef<${JSON.stringify(REF_KIND[kind])}, {}, unknown, ${JSON.stringify(n)}>;`),
    'void [query, mutation, action, internalQuery, internalMutation, internalAction, job];',
  ];
  const t = typecheck('rights', header, typed.map((c, i) => [
    `export const case${i} = ${c.function.kind}({ ${tsDecl(c)}, args: {},`,
    `  handler: async (ctx) => { ${tsAccess(c.access)}; },`,
    '});',
  ]));

  test('файл сценариев без ошибок вне сценариев', () => {
    expect(t.outside, t.output).toEqual([]);
  });

  test.each(typed.map((c, i) => [c.name, c, i] as const))('%s', (_, c, i) => {
    // Ошибка в строке объявления значит, что сценарий не выражается в типах: это ошибка каталога или типов
    expect(t.firstLine(i), `${c.name}: объявление не компилируется`).toEqual([]);
    expect(t.errors(i).length === 0 ? 'allow' : 'deny', `${c.name}\n${t.errors(i).join('\n')}`).toBe(c.allow ? 'allow' : 'deny');
  });
});
