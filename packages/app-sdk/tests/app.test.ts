import { describe, expect, test } from 'vitest';
import fixture from '../contract/declarations.json' with { type: 'json' };
import { artifactProblems, builtDb, type BuiltApp, type BuiltFunction } from '../src/app.ts';
import { contractTypes, type AppContract } from '../src/build/apps.ts';
import { typecheck } from './tsc.ts';

/** Случай это `app.json` сборки с именем. `tables`: свои таблицы схемы, без них общие. */
type Case = BuiltApp & { name: string; tables?: string[] };
type Bad = { name: string; problem: string; typed?: boolean; base: string; patch: Record<string, unknown> & { functions?: Record<string, unknown> } };
const ok = fixture.ok as unknown as Case[];
const bad = fixture.bad as unknown as Bad[];

/** Слияние по правилу фикстуры: объекты по ключам, массивы и значения заменяют, null удаляет ключ. */
function merge(base: unknown, patch: unknown): unknown {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out: Record<string, unknown> = base && typeof base === 'object' && !Array.isArray(base) ? { ...(base as Record<string, unknown>) } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
  }
  return out;
}

const byName = new Map(ok.map((c) => [c.name, c]));
/** Плохой случай целиком: его ok-случай с изменением. */
function applied(b: Bad): Case {
  const base = byName.get(b.base);
  if (!base) throw new Error(`${b.name}: ok-случая «${b.base}» нет`);
  return { ...(merge(base, b.patch) as Case), name: b.name };
}
/** Функция, которую меняет изменение: первая из patch, иначе первая в случае. */
function changed(b: Bad, c: Case): [string, BuiltFunction] {
  const name = Object.entries(b.patch.functions ?? {}).find(([, v]) => v !== null)?.[0] ?? Object.keys(c.functions)[0]!;
  return [name, c.functions[name]!];
}

const problemsOf = ({ name: _, tables = fixture.tables, ...app }: Case) => artifactProblems(app, tables);

describe('declarations.json: загрузка версии принимает', () => {
  test.each(ok.map((c) => [c.name, c] as const))('%s', (_, c) => {
    expect(problemsOf(c)).toEqual([]);
  });
});

describe('declarations.json: загрузка версии отклоняет', () => {
  test.each(bad.map((b) => [b.name, b] as const))('%s', (_, b) => {
    const problems = problemsOf(applied(b));
    expect(problems.some((p) => p.includes(b.problem)), `${b.problem}\n${problems.join('\n')}`).toBe(true);
  });
  test('изменение одно: patch меняет одну функцию или одну часть app.json', () => {
    for (const b of bad) {
      const fns = Object.entries(b.patch.functions ?? {});
      const parts = Object.keys(b.patch).filter((k) => k !== 'functions');
      // Переименование это удаление и новая функция, добавление нескольких одинаковых функций это одно изменение счётчика
      const kinds = new Set(fns.map(([, v]) => (v === null ? 'removed' : 'set')));
      expect(fns.length === 0 || parts.length === 0, b.name).toBe(true);
      expect(parts.length <= 1, b.name).toBe(true);
      for (const p of parts) expect(['db', 'audiences', 'schedules', 'connections', 'connectors', 'apps', 'browser'], b.name).toContain(p);
      if (fns.length > 1) expect(kinds.has('removed') || new Set(fns.map(([, v]) => JSON.stringify(v))).size === 1, b.name).toBe(true);
    }
  });
});

describe('declarations.json: typed: false не компилируется', () => {
  const typed = bad.filter((b) => b.typed === false).map((b) => ({ b, c: applied(b) }));
  // ok с одной функцией: то же объявление в коде компилируется
  const single = ok.filter((c) => Object.keys(c.functions).length === 1);
  const all = [...ok, ...bad.map(applied)];
  const names = [...new Set(all.flatMap((c) => Object.keys(c.functions)))];
  const audiences = [...new Set(all.flatMap((c) => [...Object.keys(c.audiences ?? {}), ...Object.values(c.functions).flatMap((f) => f.audiences ?? [])]))]
    .filter((a) => /^[A-Za-z_]\w*$/.test(a));
  // Функции других приложений всех ok-случаев: одно имя привязки в них одно и то же приложение
  const contracts: Record<string, AppContract> = {};
  for (const [name, a] of ok.flatMap((c) => Object.entries(c.apps ?? {}))) {
    contracts[name] = { id: a.id, functions: { ...contracts[name]?.functions, ...(a.functions as AppContract['functions']) } };
  }
  const header = [
    'import { audience, createFunctions, defineSchema, defineTable, v } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${fixture.tables.filter((t) => !t.startsWith('_')).map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `const fns = createFunctions<typeof schema, PachcaApi, ${names.map((n) => JSON.stringify(n)).join(' | ')}, Apps>();`,
    ...contractTypes({ valid: contracts, broken: {} }).trimEnd().split('\n'),
    ...audiences.map((a) => `const ${a} = audience({ name: ${JSON.stringify(a)}, docs: ${JSON.stringify(a)} });`),
    `void [${audiences.join(', ')}];`,
  ];
  /** Объявление, как его пишет автор: настройки вебхука прямо в объявлении, тип события первым аргументом pachcaEvent, аудитории по имени, returns значением v. */
  const code = ([, f]: [string, BuiltFunction], i: number) => {
    // queue кладёт сборка, в коде его нет
    const { kind, webhook, event, audiences: aud, returns, queue: _, ...decl } = f;
    const signature = webhook?.signature && { from: 'custom', ...webhook.signature };
    // Поля явно, как их пишет автор: spread линтер запрещает, а проверку лишних полей TypeScript делает только у литерала
    const fields = [
      ...Object.entries({ ...decl, ...webhook, ...(signature ? { signature } : {}), ...(kind === 'pachcaEvent' ? {} : event === undefined ? {} : { event }) }).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
      ...(aud ? [`audiences: [${aud.join(', ')}]`] : []),
      ...(returns ? ['returns: v.number()'] : []),
    ].join(', ');
    const result = kind === 'widget' ? '({ blocks: [] })' : returns ? '1' : '{}';
    const tail = kind === 'webhook' || kind === 'pachcaEvent' ? `handler: async () => ${result}` : `args: {}, handler: async () => ${result}`;
    const call = kind === 'pachcaEvent' ? `fns.pachcaEvent(${JSON.stringify(event)}, ` : `fns.${kind}(`;
    return [`export const case${i} = ${call}{ ${fields ? `${fields}, ` : ''}${tail} });`];
  };
  const t = typecheck('declarations', header, [...typed.map(({ b, c }) => changed(b, c)), ...single.map((c) => Object.entries(c.functions)[0]!)].map(code));
  test('заголовок компилируется', () => expect(t.outside, t.output).toEqual([]));
  test.each(typed.map(({ b }, i) => [b.name, i] as const))('%s', (_, i) => {
    expect(t.errors(i).length, t.output).toBeGreaterThan(0);
  });
  test.each(single.map((c, i) => [c.name, typed.length + i] as const))('ok компилируется: %s', (_, i) => {
    expect(t.errors(i), t.output).toEqual([]);
  });
  test('то же объявление без нарушения компилируется', () => {
    const fine = typecheck('declarations-ok', header, [
      ['export const a = fns.query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, files: "read", args: {}, handler: async () => {} });'],
      ['export const b = fns.action({ docs: "x", callers: { api: true }, audiences: [planners], returns: v.number(), pachca: { user: ["chats:read"], bot: ["messages:create"] }, fetch: ["api.example.com"], calls: ["a.get"], args: {}, handler: async () => 1 });'],
      ['export const c = fns.internalMutation({ docs: "x", db: { write: ["notes"] }, files: "write", calls: ["notes.send"], args: {}, handler: async () => {} });'],
      ['export const d = fns.pachcaEvent("button.click", { docs: "x", audiences: [planners, admins], calls: ["t.save"], handler: async () => {} });'],
    ]);
    expect([...fine.outside, ...fine.errors(0), ...fine.errors(1), ...fine.errors(2), ...fine.errors(3)], fine.output).toEqual([]);
  });
});

test('функцию, которая зовёт другое приложение от имени сотрудника, нельзя поставить от бота', () => {
  const app: BuiltApp = {
    functions: {
      'chat.sql': { kind: 'action', docs: 'Выполняет запрос', callers: { ui: true }, apps: { metabase: { user: ['reports.sql'] } } },
      'chat.approve': { kind: 'mutation', docs: 'Разрешает запрос', callers: { ui: true }, calls: ['chat.sql'], queue: { bot: ['chat.sql'], user: [] } },
    },
    apps: { metabase: { id: 'm4t8b2x6c9qz', functions: { 'reports.sql': { kind: 'action', args: {} } } } },
  };
  expect(artifactProblems(app, fixture.tables).join('\n')).toContain('chat.approve: ставит в очередь chat.sql, а ей нужен сотрудник (apps.metabase.user)');
});

test('db ставится таблицам, вебхукам, событиям и расписаниям', () => {
  expect(builtDb({}, ['_scheduled', '_schedules'])).toBe(false);
  expect(builtDb({}, ['notes', '_scheduled'])).toBe(true);
  expect(builtDb({ 'a.on': { kind: 'pachcaEvent', event: 'message.new' } }, [])).toBe(true);
  expect(builtDb({ 'h.x': { kind: 'webhook' } }, [])).toBe(true);
  expect(builtDb({ 'a.run': { kind: 'internalAction' } }, [], { morning: { run: 'a.run', every: 60 } })).toBe(true);
});

describe('пределы на всё приложение', () => {
  const action = (fetch: string[]): BuiltFunction => ({ kind: 'action', docs: 'Ходит', callers: { ui: true }, fetch });
  const hook = (secret: string): BuiltFunction => ({ kind: 'webhook', docs: 'Заказы', webhook: { signature: { header: 'X-Signature', secret, value: '{hex}' } } });
  const hosts = (from: number, n: number) => Array.from({ length: n }, (_, i) => `h${from + i}.example.com`);
  const problems = (app: BuiltApp) => artifactProblems(app, fixture.tables);

  test('прокси один: у одного подключения проходит, у двух отказ с одним именем секрета и с разными', () => {
    const tg = { secret: 'TG_TOKEN', path: '/bot{key}', proxy: 'PROXY_URL' };
    const functions = { 'a.send': action(['api.telegram.org', 'b.example.com']) };
    expect(problems({ functions, connections: { 'api.telegram.org': tg, 'b.example.com': { secret: 'B_KEY', header: 'X-Key' } } })).toEqual([]);
    const refusal = 'прокси у приложения один, и указать его можно только у одного подключения, а proxy стоит у подключений api.telegram.org, b.example.com';
    for (const proxy of ['PROXY_URL', 'OTHER_PROXY']) {
      expect(problems({ functions, connections: { 'api.telegram.org': tg, 'b.example.com': { secret: 'B_KEY', header: 'X-Key', proxy } } })).toEqual([refusal]);
    }
  });

  test('прокси не повторяет ключ другого подключения и секрет подписи вебхука', () => {
    const functions = { 'a.send': action(['api.telegram.org', 'b.example.com']) };
    const connections = { 'api.telegram.org': { secret: 'TG_TOKEN', path: '/bot{key}', proxy: 'B_KEY' }, 'b.example.com': { secret: 'B_KEY', header: 'X-Key' } };
    expect(problems({ functions, connections })).toEqual(['подключение api.telegram.org: прокси B_KEY уже ключ подключения b.example.com, для прокси нужен свой секрет']);
    const signed = { functions: { ...functions, 'hooks.orders': hook('PROXY_URL') }, connections: { ...connections, 'api.telegram.org': { ...connections['api.telegram.org'], proxy: 'PROXY_URL' } }, db: true };
    expect(problems(signed)).toEqual(['hooks.orders: секрет PROXY_URL уже у подключения api.telegram.org, для подписи нужен свой']);
  });

  test('прокси с именем ключа своего подключения: один отказ, без «уже ключ подключения»', () => {
    const functions = { 'a.send': action(['api.telegram.org']) };
    const connections = { 'api.telegram.org': { secret: 'TG_TOKEN', path: '/bot{key}', proxy: 'TG_TOKEN' } };
    expect(problems({ functions, connections })).toEqual(['подключение api.telegram.org: для прокси нужен свой секрет, не ключ подключения']);
  });

  test('подключений больше 20: один отказ, хосты этих подключений не дают второго', () => {
    const many = hosts(0, 21);
    const connections = Object.fromEntries(many.map((h) => [h, {}]));
    expect(problems({ functions: { 'a.run': action(many) }, connections })).toEqual(['подключений больше 20']);
  });

  test('внешних хостов не больше 20: fetch функций, подключения и коннекторы считаются вместе, без повторов', () => {
    const app = (extra: number): BuiltApp => ({
      functions: { 'a.one': action(hosts(0, 8)), 'a.two': action([...hosts(4, 8), 'api.example.com']), 'a.three': action(['sentry.example.com']) },
      connections: { 'api.example.com': { secret: 'API_KEY', header: 'Authorization' }, ...Object.fromEntries(hosts(100, extra).map((h) => [h, {}])) },
      connectors: { sentry: { hosts: ['sentry.example.com', ...hosts(12, 4)], scopes: [] } },
    });
    // 12 хостов fetch, api.example.com, 5 у коннектора и подключения без ключа
    expect(problems(app(2))).toEqual([]);
    expect(problems(app(3))).toEqual(['внешних хостов больше 20: хосты fetch функций, подключений и коннекторов вместе']);
  });

  test('секретов не больше 20: ключи подключений, прокси и подписи вебхуков считаются вместе', () => {
    const headers = (n: number) => Array.from({ length: n }, (_, i) => ({ header: `X-Key-${i}`, secret: `KEY_${i}` }));
    const app = (keys: number): BuiltApp => ({
      functions: { 'a.run': action(['bi.example.com']), 'hooks.orders': hook('ORDERS_SECRET'), 'hooks.refunds': hook('ORDERS_SECRET') },
      connections: { 'bi.example.com': { headers: headers(keys), proxy: 'PROXY_URL' } },
      db: true,
    });
    expect(problems(app(18))).toEqual([]);
    expect(problems(app(19))).toEqual(['секретов больше 20: ключи подключений, прокси и подписи вебхуков считаются вместе']);
    expect(problems(app(21))).toEqual(['ключей подключений больше 20']);
  });
});
