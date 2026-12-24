// Вызов функций другого приложения: `ctx.apps` в сборке, контракты `apps/<имя>.json` и их сверка (contract/apps.json).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import fixture from '../contract/apps.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import type { AppsTransport } from '../src/apps.ts';
import type { BuiltFunction } from '../src/app.ts';
import {
  brokenContracts, builtApps, compatible, contractId, contractTypes, contractWarnings, IGNORED_KEYWORDS, plainText, readContracts, usedFunctions,
  type AppContract, type ContractFunction, type ContractShape,
} from '../src/build/apps.ts';
import { bundleError } from '../src/build/internal.ts';
import { declaredCtx } from '../src/client.ts';
import { AppCallError, AppError } from '../src/server.ts';
import { same } from './contract.ts';

const { transport } = fixture;
type Fn = (args?: unknown, options?: { idempotencyKey?: string }) => Promise<unknown>;
type Side = Record<string, Record<string, Fn>>;
type Apps = (app: { kind: 'app'; name: string }) => { user: Side; bot: Side };
/** Переменная из `_generated/apps.ts`. */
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
const METABASE: AppContract = { id: 'lzvwvexo2ccq', name: 'Отчёты', version: 14, modes: { staging: 'qwertyuiop12' }, functions: { 'reports.sql': SQL, 'reports.saved': SAVED, 'reports.refresh': REFRESH } };

/** Папка с файлами `apps/`. */
function folder(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-apps-'));
  mkdirSync(join(dir, 'apps'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, 'apps', name), typeof content === 'string' ? content : JSON.stringify(content));
  return dir;
}
const action = (apps: BuiltFunction['apps']): BuiltFunction => ({ kind: 'action', docs: 'x', callers: { ui: true }, apps });

describe('контракты apps/<имя>.json', () => {
  test('нет папки apps: пусто', () => {
    expect(readContracts(mkdtempSync(join(tmpdir(), 'pachca-apps-')))).toEqual({ valid: {}, broken: {} });
  });

  test('чужой JSON ломает сборку, только если на его имя ссылается функция', () => {
    const c = readContracts(folder({ 'metabase.json': METABASE, 'list.json': [1, 2], 'text.json': '{', 'readme.md': '#', 'crm.json': { id: 'qwertyuiop12', functions: { 'deals.list; process.exit()': SAVED } } }));
    expect(Object.keys(c.valid)).toEqual(['metabase']);
    expect(c.broken).toEqual({ crm: 'имя функции это модуль.функция латиницей', list: 'не объект JSON', text: 'это не JSON' });
    const functions = { 'a.b': action({ metabase: { user: ['reports.sql'] }, crm: { user: ['deals.list'] } }) };
    expect(brokenContracts(c, functions)).toEqual(['apps/crm.json: имя функции это модуль.функция латиницей. Удалите файл и запишите контракт заново: npx pachca-app use <id> --as crm']);
    expect(contractWarnings(c, functions)).toEqual(['apps/list.json: не контракт приложения (не объект JSON), сборка его не читает', 'apps/text.json: не контракт приложения (это не JSON), сборка его не читает']);
    expect(contractWarnings(c, {})).toContain('apps/metabase.json: функции этого приложения никто не вызывает (apps в объявлении функции)');
  });

  test('имя файла не станет переменной: контракт не читается, `_generated/apps.ts` остаётся целым', () => {
    const c = readContracts(folder({ 'sales-bi.json': METABASE, 'new.json': METABASE, 'await.json': METABASE, 'Crm.json': METABASE, 'sales_bi.json': METABASE }));
    expect(Object.keys(c.valid)).toEqual(['sales_bi']);
    const hint = 'имя это строчные латинские буквы, цифры и _, с буквы, до 32 символов';
    expect(c.broken).toEqual({ Crm: hint, 'sales-bi': hint, await: 'await это служебное слово JavaScript', new: 'new это служебное слово JavaScript' });
    expect(contractTypes(c).match(/^export const .*$/gm)).toEqual(['export const sales_biApp = { kind: "app", name: "sales_bi" } as const;']);
  });

  test('переменной приложения ещё нет: сборка говорит, какой командой её получить', () => {
    const error = (text: string) => ({ errors: [{ text, location: { file: 'server/report.ts', line: 2 } }] });
    expect(bundleError(error('No matching export in "_generated/apps.ts" for import "crm"'))).toBe('server/report.ts:2: приложения crm нет в apps, выполните npx pachca-app use <id> --as crm');
    expect(bundleError(error('No matching export in "server/lib/a.ts" for import "crm"'))).toBe('server/report.ts:2: No matching export in "server/lib/a.ts" for import "crm"');
  });

  test('app.json: id по режиму, только используемые функции, без описаний и returns у задания', () => {
    const contracts = { valid: { metabase: METABASE }, broken: {} };
    const functions = { 'a.b': action({ metabase: { user: ['reports.sql'] } }), 'a.c': action({ metabase: { bot: ['reports.refresh'] } }) };
    const { docs: _, ...sql } = SQL;
    expect(builtApps(contracts, functions, 'production')).toEqual({ metabase: { id: 'lzvwvexo2ccq', functions: { 'reports.refresh': { kind: 'job', args: REFRESH.args }, 'reports.sql': sql } } });
    expect(builtApps(contracts, functions, 'staging')!.metabase!.id).toBe('qwertyuiop12');
    expect(contractId(METABASE, 'dev')).toBe('lzvwvexo2ccq');
    expect(contractId(METABASE, 'constructor')).toBe('lzvwvexo2ccq');
    expect(builtApps(contracts, { 'a.b': action(undefined) }, 'production')).toBeUndefined();
    expect([...usedFunctions(functions, 'user').get('metabase')!]).toEqual(['reports.sql']);
    expect([...usedFunctions(functions).get('metabase')!].sort()).toEqual(['reports.refresh', 'reports.sql']);
  });

  test('типы и переменная приложения: аргументы, результат, номер задания, необязательные поля', () => {
    expect(contractTypes({ valid: { metabase: METABASE }, broken: {} })).toBe(`/** Функции других приложений из apps/*.json: аргументы и то, что возвращает вызов (у job номер задания). */
export type Apps = {
  "metabase": {
    /** Выполняет вопрос */
    "reports.sql": { args: { "question": string; "limit"?: number }; returns: { "rows": number }; needsUser: true };
    "reports.saved": { args: Record<string, never>; returns: Array<string | null> };
    /** Обновляет */
    "reports.refresh": { args: { "day": string }; returns: number };
  };
};

/** Приложение «Отчёты»: ctx.apps(metabaseApp). */
export const metabaseApp = { kind: "app", name: "metabase" } as const;
`);
    expect(contractTypes({ valid: {}, broken: {} })).toContain('export type Apps = {};\n');
  });

  test('контракт не разобрать: переменная остаётся, чтобы сборка дошла до причины, функций в типах нет', () => {
    const c = readContracts(folder({ 'crm.json': '<<<<<<< HEAD\n{}', 'sales-bi.json': '{' }));
    expect(contractTypes(c)).toBe(`/** Функции других приложений из apps/*.json: аргументы и то, что возвращает вызов (у job номер задания). */
export type Apps = {};

/** apps/crm.json: это не JSON. */
export const crmApp = { kind: "app", name: "crm" } as const;
`);
  });

  test('описание и имена чужого приложения не выходят из комментария и строк', () => {
    const evil: AppContract = { ...METABASE, name: 'CRM */ export const y = 1;\n/*', functions: { 'a.b': { ...SAVED, docs: 'конец */ export const x = 1;\n/* \u001b[31mкрасный\u202e', args: O({ 'a": string }; type Y = { "b': S }) } } };
    const text = contractTypes({ valid: { crm: evil }, broken: {} });
    expect(text).toContain('/** конец * / export const x = 1; /* [31mкрасный */\n');
    expect(text).toContain('{ "a\\": string }; type Y = { \\"b": string }');
    expect(text).toContain('/** Приложение «CRM * / export const y = 1; /*»: ctx.apps(crmApp). */\n');
    expect(text.match(/\*\//g)).toHaveLength(3);
  });

  test('текст чужого приложения для терминала: одна строка без управляющих символов', () => {
    expect(plainText('Отчёты\u001b]0;взлом\u0007\n\r второй\u202eкод\u2066')).toBe('Отчёты ]0;взлом второй код');
    expect(plainText(undefined)).toBe('');
  });
});
