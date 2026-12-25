// Вызов функций другого приложения: `ctx.apps` в сборке, контракты `apps.ts` и их сверка (contract/apps.json).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import fixture from '../contract/apps.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import type { AppsTransport } from '../src/apps.ts';
import type { BuiltFunction } from '../src/app.ts';
import {
  builtApps, compatible, contractTypes, contractWarnings, IGNORED_KEYWORDS, plainText, resolveContracts, usedFunctions,
  type AppContract, type ContractFunction, type ContractShape,
} from '../src/build/apps.ts';
import { envDefine } from '../src/build/internal.ts';
import { declaredCtx } from '../src/client.ts';
import { AppCallError, AppError } from '../src/server.ts';
import { same } from './contract.ts';

const { transport } = fixture;
type Fn = (args?: unknown, options?: { idempotencyKey?: string }) => Promise<unknown>;
type Side = Record<string, Record<string, Fn>>;
type Apps = (app: { kind: 'app'; name: string }) => { user: Side; bot: Side };
/** Привязка после загрузки модулей из apps.ts. */
const other = (name: string) => ({ kind: 'app', name }) as const;
const metabase = other('metabase');

const DECLARED = { metabase: { user: ['reports.sql'], bot: ['reports.refresh'] } };
const appsCtx = (raw?: AppsTransport, apps: BuiltFunction['apps'] = DECLARED) =>
  declaredCtx('report.build', { kind: 'action', apps } as Parameters<typeof declaredCtx>[1], raw ? { apps: raw } : {}).apps as Apps;
const caught = (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e as Error & Record<string, unknown>);

describe('ctx.apps в сборке', () => {
  test('вызов уходит платформе в формате apps.json, результат возвращается как есть', async () => {
    const sent: unknown[][] = [];
    const apps = appsCtx(async (...a) => (sent.push(a), transport.result));
    expect(await apps(metabase).user.reports!.sql!(transport.call.args, transport.call.options)).toEqual(transport.result);
    same('apps.json', 'аргументы raw.apps', sent[0], [transport.call.app, transport.call.side, transport.call.fn, transport.call.args, transport.call.options]);
    await apps(metabase).bot.reports!.refresh!();
    same('apps.json', 'вызов без аргументов и ключа', sent[1], ['metabase', 'bot', 'reports.refresh', {}, {}]);
  });

  test('отказ другого приложения это AppCallError с именем привязки, функцией и ссылкой', async () => {
    const e = await caught(appsCtx(async () => { throw Object.assign(new Error(transport.refusal.message), transport.refusal); })(metabase).user.reports!.sql!({}));
    expect(e).toBeInstanceOf(AppCallError);
    expect(e).not.toBeInstanceOf(AppError);
    const { message, ...rest } = transport.refusal;
    expect(e).toMatchObject({ ...rest, name: 'AppCallError', app: 'metabase', fn: 'reports.sql' });
    expect(e!.message).toBe(message);
    // Признак AppError отдал бы код чужого приложения экрану как отказ своего
    expect(e).not.toHaveProperty('isAppError');
  });

  test('отказ без ссылки: appUrl равен null, прочие ошибки не меняются', async () => {
    const refusal = Object.assign(new Error('нет ответа'), { isAppCallError: true, code: 'timeout', status: errors.apps.timeout, appUrl: undefined });
    expect(await caught(appsCtx(async () => { throw refusal; })(metabase).user.reports!.sql!({}))).toMatchObject({ code: 'timeout', status: 504, appUrl: null });
    const own = Object.assign(new Error('нет согласия на своё приложение'), { code: 'consent_required' });
    expect(await caught(appsCtx(async () => { throw own; })(metabase).user.reports!.sql!({}))).toBe(own);
  });

  test('необъявленное имя, сторона и функция: undeclared с подсказкой, до платформы вызов не доходит', async () => {
    let sent = 0;
    const apps = appsCtx(async () => sent++);
    expect(() => apps(other('crm'))).toThrow('report.build: приложения crm нет в объявлении функции, добавьте apps: { "crm": { … } }');
    expect(await caught(apps(metabase).bot.reports!.sql!({}))).toMatchObject({
      code: 'undeclared', message: 'report.build: функции reports.sql приложения metabase нет в объявлении функции, добавьте apps: { "metabase": { bot: ["reports.sql"] } }',
    });
    expect(await caught(apps(metabase).user.toString!.call!({}) as unknown as Promise<unknown>)).toMatchObject({ code: 'undeclared' });
    expect(() => apps(other('constructor'))).toThrow('приложения constructor нет в объявлении');
    expect(() => apps('metabase' as never)).toThrow('приложения без имени нет в объявлении');
    expect(sent).toBe(0);
  });

  test('платформа без ctx.apps: понятный отказ вместо TypeError', async () => {
    const e = await caught(appsCtx()(metabase).user.reports!.sql!({}));
    expect(e).toBeInstanceOf(AppCallError);
    expect(e).toMatchObject({ code: 'unavailable', status: errors.apps.unavailable, message: 'report.build: вызвать reports.sql приложения metabase не получилось, платформа этого ещё не умеет' });
  });

  test('вид без apps и функция без объявления: ctx.apps нет', () => {
    const kinds = ['query', 'mutation', 'internalQuery', 'internalMutation', 'widget'];
    for (const kind of kinds) expect(declaredCtx('a.b', { kind, apps: DECLARED } as never, { apps: async () => 1 }), kind).not.toHaveProperty('apps');
    expect(declaredCtx('a.b', { kind: 'action' } as never, { apps: async () => 1 })).not.toHaveProperty('apps');
  });
});

test('коды AppCallError: статусы 4xx и 5xx, неизвестный исход только у app_unavailable и timeout', () => {
  const { _comment, ...codes } = errors.apps;
  for (const [code, status] of Object.entries(codes)) expect(status, code).toBeGreaterThanOrEqual(400);
  expect([codes.contract_changed, codes.call_cycle, codes.call_too_deep]).toEqual([409, 409, 409]);
  expect(_comment).toContain('app_unavailable и timeout: исход неизвестен');
  expect(new AppCallError('x', { code: 'timeout', status: codes.timeout, app: 'crm', fn: 'a.b' }).appUrl).toBeNull();
});

describe('сверка контракта (apps.json)', () => {
  test.each(fixture.cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
    same('apps.json', c.name, compatible(c.contract as ContractShape, c.live as ContractShape), c.problem);
  });

  test('ключевые слова, которые не сравниваются', () => {
    same('apps.json', 'ignored', [...IGNORED_KEYWORDS], fixture.ignored);
  });

  test('есть и совместимые, и сломанные случаи, у job в контракте нет returns', () => {
    expect(fixture.cases.some((c) => c.problem === '')).toBe(true);
    for (const c of fixture.cases) expect('returns' in c.contract, c.name).toBe(c.contract.kind !== 'job');
  });
});

const O = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const S = { type: 'string' };
const SQL: ContractFunction = { kind: 'action', docs: 'Выполняет вопрос', args: O({ question: S, limit: { type: 'number' } }, ['question']), returns: O({ rows: { type: 'number' } }), scopes: ['chats:read'] };
const SAVED: ContractFunction = { kind: 'query', args: O({}), returns: { type: 'array', items: { anyOf: [S, { type: 'null' }] } } };
const REFRESH: ContractFunction = { kind: 'job', docs: 'Обновляет', args: O({ day: S }) };
const METABASE: AppContract = { id: 'lzvwvexo2ccq', functions: { 'reports.sql': SQL, 'reports.saved': SAVED, 'reports.refresh': REFRESH } };

function folder(code: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-apps-'));
  writeFileSync(join(dir, 'apps.ts'), code);
  return dir;
}
const action = (apps: BuiltFunction['apps']): BuiltFunction => ({ kind: 'action', docs: 'x', callers: { ui: true }, apps });

describe('контракты apps.ts', () => {
  test('режим и id из apps.ts определяют кеш, недоступные функции не попадают в типы', async () => {
    const dir = folder('export const metabaseApp = {kind: "app", id: import.meta.env.MODE === "staging" ? "qwertyuiop12" : "lzvwvexo2ccq"}');
    const prod = await envDefine(dir, 'production');
    const staging = await envDefine(dir, 'staging');
    const fn = { fn: 'reports.sql', kind: 'action' as const, args: SQL.args, returns: SQL.returns, docs: 'SQL', callers: { api: true, ui: false }, audiences: [] };
    const load = async () => [fn, { ...fn, fn: 'reports.direct', requiresDirectUser: true }, { ...fn, fn: 'reports.direct2', requires_direct_user: true }, { ...fn, fn: 'reports.ui', callers: { ui: true, api: false } }];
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
    for (const code of ['export const crm = {kind:"app",id:"lzvwvexo2ccq"}', 'export const crmApp = {kind:"app",id:"bad"}', 'export const crmApp = {kind:"app",id:"lzvwvexo2ccq"}, salesApp = crmApp']) {
      await expect(resolveContracts(folder(code), 'production', {}, async () => { throw new Error('API'); })).rejects.toThrow('apps.ts:');
    }
  });

  test('app.json: id по режиму, только используемые функции, без описаний и returns у задания', () => {
    const contracts = { metabase: METABASE };
    const functions = { 'a.b': action({ metabase: { user: ['reports.sql'] } }), 'a.c': action({ metabase: { bot: ['reports.refresh'] } }) };
    const { docs: _, ...sql } = SQL;
    expect(builtApps(contracts, functions)).toEqual({ metabase: { id: 'lzvwvexo2ccq', functions: { 'reports.refresh': { kind: 'job', args: REFRESH.args }, 'reports.sql': sql } } });
    expect(builtApps(contracts, { 'a.b': action(undefined) })).toBeUndefined();
    expect([...usedFunctions(functions, 'user').get('metabase')!]).toEqual(['reports.sql']);
    expect([...usedFunctions(functions).get('metabase')!].sort()).toEqual(['reports.refresh', 'reports.sql']);
  });

  test('типы и переменная приложения: аргументы, результат, номер задания, необязательные поля', () => {
    expect(contractTypes({ metabase: METABASE })).toBe(`import type { AppBinding } from "@pachca/app-sdk/server";
export type Apps = {
  "metabase": AppBinding<typeof import("../apps").metabaseApp> & {
    /** Выполняет вопрос */
    "reports.sql": { args: { "question": string; "limit"?: number }; returns: { "rows": number }; needsUser: true };
    "reports.saved": { args: Record<string, never>; returns: Array<string | null> };
    /** Обновляет */
    "reports.refresh": { args: { "day": string }; returns: number };
  };
};
`);
  });

  test('описание и имена чужого приложения не выходят из комментария и строк', () => {
    const evil: AppContract = { ...METABASE, functions: { 'a.b': { ...SAVED, docs: 'конец */ export const x = 1;\n/* \u001b[31mкрасный\u202e', args: O({ 'a": string }; type Y = { "b': S }) } } };
    const text = contractTypes({ crm: evil });
    expect(text).toContain('/** конец * / export const x = 1; /* [31mкрасный */\n');
    expect(text).toContain('{ "a\\": string }; type Y = { \\"b": string }');
    expect(text.match(/\*\//g)).toHaveLength(1);
  });

  test('текст чужого приложения для терминала: одна строка без управляющих символов', () => {
    expect(plainText('Отчёты\u001b]0;взлом\u0007\n\r второй\u202eкод\u2066')).toBe('Отчёты ]0;взлом второй код');
    expect(plainText(undefined)).toBe('');
  });
});
