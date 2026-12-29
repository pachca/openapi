// Вызов функций другого приложения: `ctx.apps` в сборке, контракты `apps.ts` и их сверка (contract/apps.json).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import fixture from '../contract/apps.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import { app, appsByName, bindApps, registerContracts, type AppsTransport, type RegisteredFunction } from '../src/apps.ts';
import type { BuiltFunction } from '../src/app.ts';
import {
  appEnvTypes, botCallProblems, builtApps, compatible, contractTypes, contractWarnings, IGNORED_KEYWORDS, plainText, resolveContracts, usedFunctions,
  type AppContract, type ContractFunction, type ContractShape,
} from '../src/build/apps.ts';
import { envDefine } from '../src/build/internal.ts';
import { declaredCtx } from '../src/client.ts';
import { problemText } from '../src/problems.ts';
import { AppCallError, v } from '../src/server.ts';
import { same } from './contract.ts';

const { transport } = fixture;
type Fn = (args?: unknown, options?: { idempotencyKey?: string }) => Promise<unknown>;
type Side = Record<string, Record<string, Fn>>;
type Apps = (app: unknown) => { user: Side; bot: Side };
const N = { type: 'null' } as const;
const EMPTY = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;
/** Приложения из `apps.ts` после загрузки модулей: контракты и имена привязок. */
const bindings = { metabaseApp: app({ id: 'lzvwvexo2ccq' }), crmApp: app({ id: 'qwertyuiop12' }) };
registerContracts({
  lzvwvexo2ccq: {
    'reports.sql': {
      kind: 'action',
      args: { type: 'object', properties: { question: { type: 'string' }, limit: { type: 'number' }, note: { type: 'integer', 'x-table': 'notes', 'x-ref': true } }, required: ['question', 'note'], additionalProperties: false },
      returns: { type: 'array', items: { anyOf: [{ type: 'string' }, N] } },
    },
    'reports.refresh': { kind: 'job', args: EMPTY, returns: N },
  } as unknown as Record<string, RegisteredFunction>,
});
bindApps(bindings, { metabase: 'lzvwvexo2ccq', crm: 'qwertyuiop12' });
// Типов контракта в этом файле нет, их проверяет tests/types/helper.types.ts
const untyped = (value: unknown) => value as any;
const [metabase, crm] = [untyped(bindings.metabaseApp), untyped(bindings.crmApp)];

const DECLARED = { metabase: { user: ['reports.sql'], bot: ['reports.refresh'] } };
const appsCtx = (raw?: AppsTransport, apps: BuiltFunction['apps'] = DECLARED) =>
  declaredCtx('report.build', { kind: 'action', apps } as Parameters<typeof declaredCtx>[1], raw ? { apps: raw } : {}).apps as Apps;
const caught = (p: Promise<unknown>) => Promise.resolve(p).then((value) => (value as {error: Error & Record<string,unknown>}).error, (e: unknown) => e as Error & Record<string, unknown>);

describe('ctx.apps в сборке', () => {
  test('вызов уходит платформе в формате apps.json, результат возвращается как есть', async () => {
    const sent: unknown[][] = [];
    const apps = appsCtx(async (...a) => (sent.push(a), transport.result));
    expect(await apps(metabase).user.reports!.sql!(transport.call.args, transport.call.options)).toMatchObject({value: transport.result});
    same('apps.json', 'аргументы raw.apps', sent[0], [transport.call.app, transport.call.side, transport.call.fn, transport.call.args, transport.call.options]);
    await apps(metabase).bot.reports!.refresh!();
    same('apps.json', 'вызов без аргументов и ключа', sent[1], ['metabase', 'bot', 'reports.refresh', {}, {}]);
  });

  test('отказ другого приложения это AppCallError с именем привязки, функцией и ссылкой', async () => {
    const e = await caught(appsCtx(async () => { throw Object.assign(new Error(transport.refusal.message), transport.refusal); })(metabase).user.reports!.sql!({}));
    expect(e).toBeInstanceOf(AppCallError);

    const { message, ...rest } = transport.refusal;
    expect(e).toMatchObject({ ...rest, name: 'AppCallError', app: 'metabase', fn: 'reports.sql' });
    expect(e!.message).toBe(message);
    // Признак AppError отдал бы код чужого приложения экрану как отказ своего
    expect(e).not.toHaveProperty('isAppError');
  });

  test('отказ без ссылки: appUrl равен null, прочие ошибки не меняются', async () => {
    const refusal = Object.assign(new Error('нет ответа'), { isAppCallError: true, code: 'timeout', status: errors.apps.platform_timeout, appUrl: undefined });
    expect(await caught(appsCtx(async () => { throw refusal; })(metabase).user.reports!.sql!({}))).toMatchObject({ code: 'timeout', status: 504, appUrl: null });
    const own = Object.assign(new Error('нет согласия на своё приложение'), { code: 'consent_required' });
    expect(await caught(appsCtx(async () => { throw own; })(metabase).user.reports!.sql!({}))).toBe(own);
  });

  test('необъявленное имя, сторона и функция: undeclared с подсказкой, до платформы вызов не доходит', async () => {
    let sent = 0;
    const apps = appsCtx(async () => sent++);
    expect(() => apps(crm)).toThrow('report.build: приложения crm нет в объявлении функции, добавьте его функции в apps: { user: [...] } или { bot: [...] }');
    expect(await caught(apps(metabase).bot.reports!.sql!({}))).toMatchObject({
      code: 'platform_undeclared', message: 'report.build: функции reports.sql приложения metabase нет в объявлении функции, добавьте apps: { bot: [metabaseApp.reports.sql] }',
    });
    expect(await caught(apps(metabase).user.toString!.call!({}) as unknown as Promise<unknown>)).toMatchObject({ code: 'platform_undeclared' });
    expect(() => apps({ ...metabase, name: 'metabase' })).toThrow('приложения без имени нет в объявлении');
    expect(() => apps(app({ id: 'lzvwvexo2ccq' }))).toThrow('приложения без имени нет в объявлении');
    expect(() => apps('metabase' as never)).toThrow('приложения без имени нет в объявлении');
    expect(sent).toBe(0);
  });

  test('платформа без ctx.apps: понятный отказ вместо TypeError', async () => {
    const e = await caught(appsCtx()(metabase).user.reports!.sql!({}));
    expect(e).toBeInstanceOf(AppCallError);
    expect(e).toMatchObject({ code: 'platform_unavailable', status: errors.apps.platform_unavailable, message: 'report.build: вызвать reports.sql приложения metabase не получилось, платформа этого ещё не умеет' });
  });

  test('вид без apps и функция без объявления: ctx.apps нет', () => {
    const kinds = ['query', 'mutation', 'widget'];
    for (const kind of kinds) expect(declaredCtx('a.b', { kind, apps: DECLARED } as never, { apps: async () => 1 }), kind).not.toHaveProperty('apps');
    expect(declaredCtx('a.b', { kind: 'action' } as never, { apps: async () => 1 })).not.toHaveProperty('apps');
  });

  test('чужое задание: от бота вне job вызов отдаёт номер, иначе его только ждут через ctx.job.call', async () => {
    const jobs = { metabase: { user: ['reports.refresh'], bot: ['reports.refresh'] } };
    expect(await appsCtx(async () => 7, jobs)(metabase).bot.reports!.refresh!()).toMatchObject({value: 7});
    expect(await caught(appsCtx(async () => 7, jobs)(metabase).user.reports!.refresh!())).toMatchObject({
      code: 'platform_undeclared',
      message: 'report.build: reports.refresh приложения metabase это job, от имени сотрудника его вызывают из своего job: return ctx.job.call(ctx.apps(metabaseApp).user.reports.refresh, args)',
    });
    let sent = 0;
    const call = vi.fn((..._: unknown[]) => 'описание');
    const ctx = declaredCtx('report.build', { kind: 'job', type: 'action', apps: jobs }, { apps: async () => sent++, job: { call } });
    const refresh = (ctx.apps as Apps)(metabase).bot.reports!.refresh!;
    expect(await caught(refresh())).toMatchObject({ code: 'platform_undeclared', message: expect.stringContaining('верните return ctx.job.call(ctx.apps(metabaseApp).bot.reports.refresh, args)') });
    expect((ctx.job as { call: (...a: unknown[]) => unknown }).call(refresh, {}, { delay: 5000 })).toBe('описание');
    expect(call).toHaveBeenCalledWith({ app: 'metabase', side: 'bot', fn: 'reports.refresh' }, {}, { delay: 5000 });
    expect(sent).toBe(0);
  });
});

describe('ссылки apps.ts', () => {
  test('объявление по имени привязки, одна ссылка на функцию', () => {
    expect(appsByName('a.b', { user: [metabase.reports.sql], bot: [metabase.reports.refresh, crm.deals.count] })).toEqual({ metabase: { user: ['reports.sql'], bot: ['reports.refresh'] }, crm: { bot: ['deals.count'] } });
    expect(metabase.reports.sql).toBe(metabase.reports.sql);
    expect(() => appsByName('a.b', { user: ['reports.sql'] })).toThrow('a.b: apps.user: перечисляйте ссылки из apps.ts, например metabaseApp.sales.byRegion');
    expect(() => appsByName('a.b', { bot: [untyped(app({ id: 'an4lyst7demo' })).analysis.run] })).toThrow('a.b: apps.bot: приложение an4lyst7demo не экспортировано из apps.ts');
  });

  test('args и returns это описания v: их берут в свою функцию', () => {
    const { args, returns } = metabase.reports.sql;
    expect(Object.keys(args)).toEqual(['question', 'limit', 'note']);
    expect(v.object(args).schema).toEqual({ type: 'object', properties: { question: { type: 'string' }, limit: { type: 'number' }, note: { type: 'integer' } }, required: ['question', 'note'], additionalProperties: false });
    expect(returns.schema).toEqual({ type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'null' }] } });
    expect(() => metabase.reports.drop.args).toThrow('apps.ts: в контракте приложения metabase нет функции reports.drop, обновите контракт командой npx pachca-app check');
  });

  test('id, который изменился во время сборки', () => {
    expect(() => bindApps(bindings, { metabase: 'other1234567' })).toThrow('apps.ts: изменился id metabaseApp во время сборки');
  });
});

test('коды AppCallError: статусы 4xx и 5xx, неизвестный исход только у app_unavailable и timeout', () => {
  const { _comment, ...codes } = errors.apps;
  for (const [code, status] of Object.entries(codes)) expect(status, code).toBeGreaterThanOrEqual(400);
  expect([codes.platform_contract_changed, codes.platform_call_cycle, codes.platform_call_too_deep]).toEqual([409, 409, 409]);
  expect(_comment).toContain('platform_app_unavailable и platform_timeout: исход неизвестен');
  expect(new AppCallError('x', { code: 'timeout', status: codes.platform_timeout, app: 'crm', fn: 'a.b' }).appUrl).toBeNull();
});

describe('сверка контракта (apps.json)', () => {
  test.each(fixture.cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
    same('apps.json', c.name, compatible(c.contract as ContractShape, c.live as ContractShape), c.problem);
  });

  test('ключевые слова, которые не сравниваются', () => {
    same('apps.json', 'ignored', [...IGNORED_KEYWORDS], fixture.ignored);
  });

  test('есть и совместимые, и сломанные случаи, итог есть у каждого вида', () => {
    expect(fixture.cases.some((c) => c.problem === '')).toBe(true);
    for (const c of fixture.cases) expect(c.contract.returns, c.name).toBeDefined();
  });
});

const O = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const S = { type: 'string' };
const SQL: ContractFunction = { kind: 'action', docs: 'Выполняет вопрос', args: O({ question: S, limit: { type: 'number' } }, ['question']), returns: O({ rows: { type: 'number' } }), scopes: ['chats:read'] };
const SAVED: ContractFunction = { kind: 'query', args: O({}), returns: { type: 'array', items: { anyOf: [S, { type: 'null' }] } } };
const REFRESH: ContractFunction = { kind: 'job', docs: 'Обновляет', args: O({ day: S }), returns: N };
const METABASE: AppContract = { id: 'lzvwvexo2ccq', functions: { 'reports.sql': SQL, 'reports.saved': SAVED, 'reports.refresh': REFRESH } };

function folder(code: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-apps-'));
  writeFileSync(join(dir, 'apps.ts'), `import { app } from ${JSON.stringify(fileURLToPath(new URL('../src/server.ts', import.meta.url)))};\n${code}`);
  return dir;
}
const action = (apps: BuiltFunction['apps']): BuiltFunction => ({ kind: 'action', docs: 'x', callers: { ui: true }, apps });

describe('контракты apps.ts', () => {
  test('режим и id из apps.ts определяют кеш, недоступные функции не попадают в типы', async () => {
    const dir = folder('export const metabaseApp = app({ id: import.meta.env.MODE === "staging" ? "qwertyuiop12" : "lzvwvexo2ccq" })');
    const prod = await envDefine(dir, 'production');
    const staging = await envDefine(dir, 'staging');
    const fn = { fn: 'reports.sql', kind: 'action' as const, args: SQL.args, returns: SQL.returns, docs: 'SQL', callers: { api: true, ui: false }, audiences: [] };
    const load = async () => [fn, { ...fn, fn: 'reports.direct', requires_direct_user: true }, { ...fn, fn: 'reports.ui', callers: { ui: true, api: false } }];
    const contracts = await resolveContracts(dir, 'production', prod, load);
    expect(contracts.metabase?.id).toBe(METABASE.id);
    expect(Object.keys(contracts.metabase!.functions)).toEqual(['reports.sql']);
    expect(contractWarnings(contracts, {})).toEqual(['apps.ts: metabaseApp не используется ни одной функцией']);
    const warnings: string[] = [];
    expect(await resolveContracts(dir, 'production', prod, undefined, (m) => warnings.push(m))).toEqual(contracts);
    expect(warnings.join()).toContain('из кеша');
    await expect(resolveContracts(dir, 'staging', prod)).rejects.toThrow('нет контракта в кеше');
    await expect(resolveContracts(dir, 'production', staging)).rejects.toThrow('нет контракта в кеше');
    expect((await resolveContracts(dir, 'staging', staging, load)).metabase?.id).toBe('qwertyuiop12');
    await expect(resolveContracts(dir, 'production', prod, async () => { throw new Error('403'); })).rejects.toThrow('403');
  });

  test('ошибки в имени и id видны до запросов в API', async () => {
    for (const code of ['export const crm = app({ id: "lzvwvexo2ccq" })', 'export const crmApp = app({ id: "bad" })', 'export const crmApp = app({ id: "lzvwvexo2ccq" }), salesApp = crmApp', 'export const crmApp = { id: "lzvwvexo2ccq" }']) {
      await expect(resolveContracts(folder(code), 'production', {}, async () => { throw new Error('API'); })).rejects.toThrow('apps.ts:');
    }
  });

  test('app.json: id по режиму, только используемые функции, без описаний', () => {
    const contracts = { metabase: METABASE };
    const functions = { 'a.b': action({ metabase: { user: ['reports.sql'] } }), 'a.c': action({ metabase: { bot: ['reports.refresh'] } }) };
    const { docs: _, ...sql } = SQL;
    expect(builtApps(contracts, functions)).toEqual({ metabase: { id: 'lzvwvexo2ccq', functions: { 'reports.refresh': { kind: 'job', args: REFRESH.args, returns: N }, 'reports.sql': sql } } });
    expect(builtApps(contracts, { 'a.b': action(undefined) })).toBeUndefined();
    expect([...usedFunctions(functions, 'user').get('metabase')!]).toEqual(['reports.sql']);
    expect([...usedFunctions(functions).get('metabase')!].sort()).toEqual(['reports.refresh', 'reports.sql']);
  });

  test('типы и контракты: описания аргументов и результата, права сотрудника, необязательные поля', () => {
    expect(contractTypes({})).toBe('export {};\n');
    const text = contractTypes({ metabase: METABASE });
    const shapes = Object.fromEntries(Object.entries(METABASE.functions).map(([fn, { kind, args, returns }]) => [fn, { kind, args, returns }]));
    expect(text).toBe(`import { registerContracts } from "@pachca/app-sdk/runtime";
import type { Validator } from "@pachca/app-sdk/server";

declare module "@pachca/app-sdk/server" {
  interface AppContracts {
    "lzvwvexo2ccq": {
      "reports": {
        /** Выполняет вопрос */
        "sql": { kind: "action"; args: { "question": Validator<string, false>; "limit": Validator<number, true> }; returns: Validator<{ "rows": number }, false>; needsUser: true };
        "saved": { kind: "query"; args: {}; returns: Validator<Array<string | null>, false> };
        /** Обновляет */
        "refresh": { kind: "job"; args: { "day": Validator<string, false> }; returns: Validator<null, false> };
      };
    };
  }
}

registerContracts(${JSON.stringify({ lzvwvexo2ccq: shapes }, null, 2)});
`);
  });

  test('функция только с коннектором закрыта боту в типах и в проверке', async () => {
    const dir = folder('export const metabaseApp = app({ id: "lzvwvexo2ccq" })');
    const live = { fn: 'reports.issues', kind: 'action' as const, args: O({}), returns: N, docs: 'Ошибки', callers: { api: true, ui: false }, audiences: [] };
    const sentry = [{ app_id: 'lzvwvexo2ccq', name: 'sentry', scopes: ['org:read'] }];
    const contracts = await resolveContracts(dir, 'production', {}, async () => [{ ...live, requires_user: true, connectors: sentry }, { ...live, fn: 'reports.open' }]);
    expect(contracts.metabase!.functions['reports.issues']).toEqual({ kind: 'action', docs: 'Ошибки', args: O({}), returns: N, connectors: sentry, requires_user: true });
    expect(await resolveContracts(dir, 'production', {})).toEqual(contracts);
    const text = contractTypes(contracts);
    expect(text).toContain('"issues": { kind: "action"; args: {}; returns: Validator<null, false>; needsUser: true };');
    expect(text).toContain('"open": { kind: "action"; args: {}; returns: Validator<null, false> };');

    const job: BuiltFunction = { kind: 'job', docs: 'x', type: 'action', steps: { save: { docs: 'x', type: 'action', apps: { metabase: { bot: ['reports.issues'] } } } } };
    const problems = botCallProblems(contracts, {
      'a.b': action({ metabase: { bot: ['reports.issues', 'reports.open'] } }), 'a.c': action({ metabase: { user: ['reports.issues'] } }), 'a.d': job,
    });
    expect(problems.map((p) => problemText(p))).toEqual(['a.b', 'a.d, шаг save'].map((at) => `${at}: reports.issues работает от имени сотрудника, боту её не вызвать`));
    expect(problems[1]!.place).toEqual({ at: 'a.d, шаг save', field: 'apps.metabase.bot', item: 'reports.issues' });
    // Права Пачки видны в app.json, об этой функции скажет его проверка
    expect(botCallProblems({ metabase: METABASE }, { 'a.b': action({ metabase: { bot: ['reports.sql'] } }) })).toEqual([]);
  });

  test('описание и имена чужого приложения не выходят из комментария и строк', () => {
    const evil: AppContract = { ...METABASE, functions: { 'a.b': { ...SAVED, docs: 'конец */ export const x = 1;\n/* \u001b[31mкрасный\u202e', args: O({ 'a": string }; type Y = { "b': S }) } } };
    const text = contractTypes({ crm: evil });
    expect(text).toContain('/** конец * / export const x = 1; /* [31mкрасный */\n');
    expect(text).toContain('{ "a\\": string }; type Y = { \\"b": Validator<string, false> }');
    expect(text.match(/\*\//g)).toHaveLength(1);
  });

  test('текст чужого приложения для терминала: одна строка без управляющих символов', () => {
    expect(plainText('Отчёты\u001b]0;взлом\u0007\n\r второй\u202eкод\u2066')).toBe('Отчёты ]0;взлом второй код');
    expect(plainText(undefined)).toBe('');
  });
});

test('id из окружения: тип переменной это её значение в этом режиме, без значения ветка не выполняется', () => {
  const env = { MODE: 'staging', VITE_REPORTS_ID: 'lzvwvexo2ccq', VITE_OTHER: 'x' };
  const source = 'export const metabaseApp = app({ id: import.meta.env.MODE === "staging" ? import.meta.env.VITE_REPORTS_ID : import.meta.env.VITE_PRODUCTION_ID });';
  expect(appEnvTypes({ metabase: METABASE }, env, source)).toBe('interface ImportMetaEnv {\n  readonly "VITE_REPORTS_ID": "lzvwvexo2ccq";\n  readonly "VITE_PRODUCTION_ID": never;\n}\n');
  expect(appEnvTypes({ metabase: METABASE }, env, 'export { metabaseApp } from "./shared/apps";')).toBe('interface ImportMetaEnv {\n  readonly "VITE_REPORTS_ID": "lzvwvexo2ccq";\n}\n');
  expect(appEnvTypes({}, env, source)).toBe('');
});
