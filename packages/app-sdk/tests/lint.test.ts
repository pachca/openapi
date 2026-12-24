// Линтер check: обходы типов, которые он отклоняет, и предупреждения об объявленном, но не использованном.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { lintSources, usageWarnings, withQueue } from '../src/build/lint.ts';
import type { BuiltConnector, BuiltFunction } from '../src/app.ts';

const root = fileURLToPath(new URL('./.lint/', import.meta.url));
let n = 0;

const HEAD = 'import { audience, connection, connector, v } from "@pachca/app-sdk/server";\nimport { api, internal } from "../_generated/api"; import { crm } from "../_generated/apps";\nimport { query, mutation, action, internalAction, webhook, cron, type Ctx } from "../_generated/server";\n';

/** Линтер на server/m.ts с шапкой импортов и другими файлами приложения (`other`: путь → код). */
async function lint(code: string, head = HEAD, other: Record<string, string> = {}) {
  const dir = join(root, String(n++));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'server/lib'), { recursive: true });
  writeFileSync(join(dir, 'server/m.ts'), head + code);
  for (const [rel, text] of Object.entries(other)) writeFileSync(join(dir, rel), text);
  return lintSources(dir, ['server/m.ts', ...Object.keys(other)]);
}

describe('отклоняет', () => {
  const bad: [string, string, RegExp][] = [
    ['spread в объявлении', 'const base = { db: { read: ["notes"] } };\nexport const q = query({ docs: "x", ...base, args: {}, handler: async (ctx) => 1 });', /не бывает \.\.\.spread/],
    ['объявление из переменной', 'const def = { docs: "x", args: {}, handler: async () => 1 };\nexport const q = query(def);', /пишется объектом/],
    ['docs из переменной', 'const d = "x";\nexport const q = query({ docs: d, args: {}, handler: async () => 1 });', /docs только литералом/],
    ['таблицы из переменной', 'const t = ["notes"];\nexport const q = query({ docs: "x", db: { read: t }, args: {}, handler: async () => 1 });', /db только литералом/],
    ['скоупы шаблоном с выражением', 'const s = "create";\nexport const a = action({ docs: "x", pachca: { bot: [`messages:${s}`] }, args: {}, handler: async () => 1 });', /pachca только литералом/],
    ['calls из переменной', 'const c = ["m.q"] as const;\nexport const a = action({ docs: "x", calls: c, args: {}, handler: async () => 1 });', /calls только литералом/],
    ['timeout из переменной', 'const LONG = 600;\nexport const a = internalAction({ docs: "x", timeout: LONG, args: {}, handler: async () => 1 });', /timeout только литералом/],
    ['timeout выражением', 'export const a = internalAction({ docs: "x", timeout: 10 * 60, args: {}, handler: async () => 1 });', /timeout только литералом/],
    ['вычисляемое имя поля', 'const k = "db";\nexport const q = query({ docs: "x", [k]: { read: ["notes"] }, args: {}, handler: async () => 1 });', /не вычисляется/],
    ['fetch с переменной-строкой', 'const h = "api.example.com";\nexport const a = action({ docs: "x", fetch: [h], args: {}, handler: async () => 1 });', /fetch это список хостов/],
    ['подключение не литералом', 'const host = "api.example.com";\nexport const c = connection({ host, secret: "K", header: "X-Key" });', /connection\(\{\.\.\.\}\) только литералами/],
    ['коннектор не литералом', 'const host = "sentry.example.com";\nexport const c = connector({ name: "sentry", hosts: [host] });', /connector\(\{\.\.\.\}\) только литералами/],
    ['хосты коннектора spread', 'const hosts = ["sentry.example.com"] as const;\nexport const c = connector({ name: "sentry", hosts: [...hosts] });', /connector\(\{\.\.\.\}\) только литералами/],
    ['fetch с переменной-объектом вместо коннектора', 'const c = { kind: "connector", name: "x", hosts: ["a.example.com"] };\nexport const a = action({ docs: "x", fetch: [c], args: {}, handler: async () => 1 });', /fetch это список хостов литералами, подключений \(connection\) и коннекторов \(connector\)/],
    ['вычисляемый метод Пачки', 'export const a = action({ docs: "x", pachca: { bot: ["messages:create"] }, args: { m: v.string() }, handler: async (ctx, a) => (ctx.pachca.bot.messages as any)[a.m]() });', /вызывайте методом как есть/],
    ['часть ctx значением', 'export const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async (ctx) => { const db = ctx.db; return db.query("notes").collect(); } });', /вызывайте методом как есть/],
    ['вычисляемая сторона', 'export const a = action({ docs: "x", args: { s: v.string() }, handler: async (ctx, a) => ctx.pachca[a.s as "bot"] });', /вычисляемый доступ/],
    ['таблица из переменной', 'export const q = query({ docs: "x", db: { read: ["notes"] }, args: { t: v.string() }, handler: async (ctx, a) => ctx.db.query(a.t as "notes").collect() });', /таблица в ctx\.db\.query только строкой/],
    ['ссылка из переменной', 'const r = internal.m.q;\nexport const a = action({ docs: "x", calls: ["m.q"], args: {}, handler: async (ctx) => ctx.runQuery(r, {}) });', /ссылка в ctx\.runQuery только как есть/],
    ['ссылка в планировщик из переменной', 'export const m = mutation({ docs: "x", calls: ["m.a"], args: { r: v.string() }, handler: async (ctx, a) => ctx.scheduler.runAfter(0, a.r as never, {}) });', /ctx\.scheduler\.runAfter только как есть/],
    ['ctx деструктурирован', 'export const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async ({ db }) => db.query("notes").collect() });', /без деструктуризации/],
    ['ctx в переменную', 'export const q = query({ docs: "x", args: {}, handler: async (ctx) => { const c = ctx; return c; } });', /используйте как ctx\.db/],
    ['ctx as any', 'export const q = query({ docs: "x", args: {}, handler: async (ctx) => (ctx as any).db.query("other") });', /используйте как ctx\.db/],
    ['ctx в объекте', 'export const q = query({ docs: "x", args: {}, handler: async (ctx) => ({ ...ctx }) });', /используйте как ctx\.db/],
    ['вычисляемое в хелпере', 'function load(c: Ctx<{ db: { read: ["notes"] } }>, t: string) { return c.db.query(t as "notes"); }\nexport { load };', /таблица в ctx\.db\.query только строкой/],
    ['строитель под псевдонимом', 'const qq = query;\nexport const q = qq({ docs: "x", callers: { ui: true }, args: {}, handler: async () => 1 });', /вызывайте query\(\{…\}\) прямо/],
    ['строитель аргументом', 'declare function wrap<T>(b: T): T;\nexport const q = wrap(mutation)({ docs: "x", callers: { ui: true }, args: {}, handler: async () => 1 });', /вызывайте mutation\(\{…\}\) прямо/],
    ['ссылка из _generated в fetch', 'export const a = action({ docs: "x", callers: { ui: true }, fetch: [internal], args: {}, handler: async () => 1 });', /fetch это список хостов/],
    ['аудитория строкой', 'export const q = query({ docs: "x", callers: { ui: true }, audiences: ["planners"], args: {}, handler: async () => 1 });', /audiences это список аудиторий/],
    ['аудитории из переменной', 'export const p = audience({ name: "П", docs: "x" });\nconst list = [p] as const;\nexport const q = query({ docs: "x", callers: { ui: true }, audiences: list, args: {}, handler: async () => 1 });', /audiences это список аудиторий/],
    ['аудитория выражением', 'export const p = audience({ name: "П", docs: "x" });\nexport const q = query({ docs: "x", callers: { ui: true }, audiences: [true ? p : p], args: {}, handler: async () => 1 });', /audiences это список аудиторий/],
    ['ссылка из _generated в audiences', 'export const q = query({ docs: "x", callers: { ui: true }, audiences: [api], args: {}, handler: async () => 1 });', /audiences это список аудиторий/],
    ['описание аудитории не литералом', 'const d = "x";\nexport const p = audience({ name: "П", docs: d });', /audience\(\{ name, docs \}\) только литералом/],
    ['аудитория не экспортом', 'export const all = [audience({ name: "П", docs: "x" })];', /аудиторию объявляйте экспортом/],
    ['время расписания из переменной', 'const time = "0 9 * * *";\nexport const morning = cron({ docs: "x", run: "m.a", args: {}, as: "bot", cron: time, timezone: "UTC" });', /cron\(\{\.\.\.\}\) только литералами/],
    ['аргументы расписания вызовом', 'export const morning = cron({ docs: "x", run: "m.a", args: { at: Date.now() }, as: "bot", every: { hours: 1 } });', /cron\(\{\.\.\.\}\) только литералами/],
    ['расписание со spread', 'const time = { every: { hours: 1 } } as const;\nexport const morning = cron({ docs: "x", run: "m.a", args: {}, as: "bot", ...time });', /cron\(\{\.\.\.\}\) только литералами/],
    ['расписание не экспортом', 'const morning = cron({ docs: "x", run: "m.a", args: {}, as: "bot", every: { hours: 1 } });\nvoid morning;', /расписание объявляйте экспортом модуля server\//],
    ['расписание в списке', 'export const all = [cron({ docs: "x", run: "m.a", args: {}, as: "bot", every: { hours: 1 } })];', /расписание объявляйте экспортом модуля server\//],
    ['строитель аргументом, хотя внутри имя заслонено', 'const wrap = (query: any) => query({ docs: "x", args: {}, handler: async () => 1 });\nexport const q = wrap(query);', /вызывайте query\(\{…\}\) прямо/],
    ['cron под псевдонимом', 'const every = cron;\nexport const morning = every({ docs: "x", run: "m.a", args: {}, every: { hours: 1 } });', /вызывайте cron\(\{…\}\) прямо/],
    ['create с расписанием из переменной', 'export const m = mutation({ docs: "x", calls: ["m.a"], args: {}, handler: async (ctx) => { const s = { name: "s", as: "bot", run: internal.m.a, args: {}, every: { hours: 1 } } as const; return ctx.scheduler.create(s); } });', /run в ctx\.scheduler\.create только ссылкой прямо в вызове/],
    ['create с функцией из переменной', 'export const m = mutation({ docs: "x", calls: ["m.a"], args: {}, handler: async (ctx) => { const run = internal.m.a; return ctx.scheduler.create({ name: "s", as: "bot", run, args: {}, every: { hours: 1 } }); } });', /run в ctx\.scheduler\.create только ссылкой прямо в вызове/],
    ['update с функцией из переменной', 'const r = internal.m.a;\nexport const m = mutation({ docs: "x", calls: ["m.a"], args: { id: v.number() }, handler: async (ctx, a) => ctx.scheduler.update(a.id as never, { as: "bot", run: r, args: {} }) });', /run в ctx\.scheduler\.update только ссылкой прямо в вызове/],
    ['другие приложения из переменной', 'const m = { metabase: { user: ["reports.sql"] } } as const;\nexport const a = action({ docs: "x", apps: m, args: {}, handler: async () => 1 });', /apps только литералом/],
    ['имя другого приложения из аргумента', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: { n: v.string() }, handler: async (ctx, a) => ctx.apps({ kind: "app", name: a.n as "crm" }).user.deals.list({}) });', /server\/m\.ts:4:.*ctx\.apps вызывайте одним выражением до функции/],
    ['другое приложение в переменной', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => { const c = ctx.apps(crm); return c.user.deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['модуль другого приложения в переменной', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => { const { deals } = ctx.apps(crm).user; return deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['функция другого приложения вычислена', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: { f: v.string() }, handler: async (ctx, a) => ctx.apps(crm).user.deals[a.f as "list"]({}) });', /ctx\.apps вызывайте одним выражением/],
    ['ctx.apps значением', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => { const apps = ctx.apps; return apps(crm).user.deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['другое приложение строкой', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => ctx.apps("crm" as never).user.deals.list({}) });', /приложение это переменная из _generated\/apps: ctx\.apps\(metabase\)/],
    ['другое приложение не из _generated/apps', 'const sales = { kind: "app", name: "crm" } as const;\nexport const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => ctx.apps(sales).user.deals.list({}) });', /приложение это переменная из _generated\/apps/],
    ['импорт SDK в fetch', 'export const a = action({ docs: "x", callers: { ui: true }, fetch: [v], args: {}, handler: async () => 1 });', /fetch это список хостов/],
  ];
  test.each(bad)('%s', async (_, code, re) => {
    const r = await lint(code);
    expect(r.problems.join('\n')).toMatch(re);
  });
  // Обходы правила «только литералы»: строители не из _generated/server и чужие значения под видом подключения или аудитории
  test('реэкспорт _generated/server', async () => {
    const r = await lint('', HEAD, { 'server/lib/b.ts': 'export { query } from "../../_generated/server";\n' });
    expect(r.problems.join('\n')).toMatch(/не реэкспортируйте _generated\/server/);
  });
  test('реэкспорт _generated/server целиком', async () => {
    const r = await lint('', HEAD, { 'server/lib/b.ts': 'export * from "../../_generated/server";\n' });
    expect(r.problems.join('\n')).toMatch(/не реэкспортируйте _generated\/server/);
  });
  test('свой createFunctions', async () => {
    const r = await lint('', 'import { createFunctions } from "@pachca/app-sdk/server";\nexport const { query } = createFunctions();\n');
    expect(r.problems.join('\n')).toMatch(/createFunctions вызывает только _generated\/server/);
  });
  test('импорт не подключения в fetch', async () => {
    const r = await lint('import { host } from "./lib/cfg";\nexport const a = action({ docs: "x", callers: { ui: true }, fetch: [host], args: {}, handler: async () => 1 });', HEAD, {
      'server/lib/cfg.ts': 'export const host = process.env.HOST as "a.example.com";\n',
    });
    expect(r.problems.join('\n')).toMatch(/host не подключение/);
  });
  test('импорт не аудитории в audiences', async () => {
    const r = await lint('import { admins } from "./lib/cfg";\nexport const q = query({ docs: "x", callers: { ui: true }, audiences: [admins], args: {}, handler: async () => 1 });', HEAD, {
      'server/lib/cfg.ts': 'export const admins = { name: "А" };\n',
    });
    expect(r.problems.join('\n')).toMatch(/admins не аудитория/);
  });
  test('импорт из файла вне сборки', async () => {
    const r = await lint('import { mail } from "./nowhere";\nexport const a = action({ docs: "x", callers: { ui: true }, fetch: [mail], args: {}, handler: async () => 1 });');
    expect(r.problems.join('\n')).toMatch(/mail не подключение/);
  });
  test('расписание в файле вне модулей server/', async () => {
    const file = 'import { cron } from "../../_generated/server";\nexport const morning = cron({ docs: "x", run: "m.a", args: {}, as: "bot", every: { hours: 1 } });\n';
    const r = await lint('', HEAD, { 'server/lib/plan.ts': file });
    expect(r.problems.join('\n')).toMatch(/server\/lib\/plan\.ts.*расписание объявляйте экспортом модуля server\//);
  });
  test('строители через import * as', async () => {
    const r = await lint('export const q = s.query({ docs: "x", callers: { ui: true }, args: {}, handler: async () => 1 });', 'import * as s from "../_generated/server";\n');
    expect(r.problems.join('\n')).toMatch(/вызывайте query\(\{…\}\) прямо/);
  });
});

describe('принимает', () => {
  const ok: [string, string][] = [
    ['обычная функция', 'export const q = query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").withIndex("by", (q) => q.eq("a", 1)).collect() });'],
    ['as const в объявлении', 'export const q = query({ docs: "x", callers: { ui: true } as const, db: { read: ["notes"] } as const, args: {}, handler: async (ctx) => ctx.db.get("notes", 1 as never) });'],
    ['подключение и хост', 'export const mail = connection({ host: "api.mail.example", secret: "MAIL_KEY", header: "Authorization", prefix: "Bearer " });\nexport const a = internalAction({ docs: "x", fetch: [mail, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://api.mail.example/send"); await ctx.fetch(`https://cdn.example.com/${1}`); } });'],
    ['коннектор и хост', 'export const sentry = connector({ name: "sentry", hosts: ["sentry.example.com"], scopes: ["org:read"] });\nexport const a = action({ docs: "x", fetch: [sentry, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://sentry.example.com/api/0/projects/"); await ctx.fetch("https://cdn.example.com/a.png"); } });'],
    ['ctx хелперу целиком', 'async function load(c: Ctx<{ db: { read: ["notes"] } }>) { return c.db.query("notes").collect(); }\nexport const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async (ctx) => load(ctx) });'],
    ['параметр и переменная с именем строителя', 'const pick = ({ query }: any) => { const { mutation, a: [action] } = query; return [query, mutation, action(1)]; };\nexport const q = query({ docs: "x", callers: { ui: true }, args: {}, handler: async () => pick({ query: {} }) });'],
    ['срок числом', 'export const a = internalAction({ docs: "x", timeout: 600, args: {}, handler: async () => 1 });'],
    ['вебхук с подписью', 'export const orders = webhook({ docs: "x", signature: { from: "custom", secret: "S", header: "X-Signature", value: "{hex}" }, id: { json: "data.id" }, calls: ["m.save"], handler: async (ctx, req) => ctx.runMutation(internal.m.save, { body: req.body }) });'],
    ['выбор из двух ссылок', 'export const m = mutation({ docs: "x", callers: { ui: true }, calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.scheduler.runAfter(0, a.f ? internal.m.a : internal.m.b, {}); } });'],
    ['функция другого приложения одним выражением', 'export const a = action({ docs: "x", callers: { ui: true }, apps: { crm: { user: ["deals.list"], bot: ["deals.sync"] } }, args: {}, handler: async (ctx) => { await ctx.apps(crm).bot.deals.sync({ day: "2026-12-02" }, { idempotencyKey: "k" }); return ctx.apps(crm).user.deals.list({}); } });'],
    // ctx хелперу без типа Ctx<…> линтер не проверяет: его цель меньше ошибок, а не безопасность. Обращение хелпера
    // к необъявленному отклонит обёртка ctx в сборке (undeclared), а предупреждений о лишнем у функции нет (escaped)
    ['ctx хелперу без типа', 'function h(c: any) { return c.db.query("other").collect(); }\nexport const q = query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => h(ctx) });'],

    ['расписание экспортом и отдельным export', 'export const morning = cron({ docs: "x", run: "m.a", args: { chatId: 198, tags: ["a", null] }, as: "bot", cron: "0 9 * * 1-5", timezone: "Europe/Moscow", missed: "last" });\nconst nightly = cron({ docs: "x", run: "m.a", args: {}, as: "bot", every: { hours: 24 } });\nexport { nightly as night };'],
    ['время расписания из переменной в create', 'export const m = mutation({ docs: "x", calls: ["m.a"], args: { h: v.number() }, handler: async (ctx, a) => { const time = { cron: `0 ${a.h} * * *`, timezone: "UTC" }; return ctx.scheduler.create({ name: "s", as: "bot", run: internal.m.a, args: {}, ...time }); } });'],
    ['ctx.run значением', 'export const a = action({ docs: "x", args: {}, handler: async (ctx) => { const run = ctx.run; return run?.runAt ?? ctx.run?.startedAt; } });'],

    ['ссылки api и internal', 'export const a = action({ docs: "x", callers: { ui: true }, calls: ["m.q", "m.m"], args: {}, handler: async (ctx) => { await ctx.runQuery(api.m.q, {}); await ctx.scheduler.runAfter(0, internal.m.m, {}); } });'],
  ];
  test.each(ok)('%s', async (_, code) => {
    expect((await lint(code)).problems).toEqual([]);
  });
  test('коннектор из своего модуля', async () => {
    const r = await lint('import { sentry } from "./services";\nexport const a = action({ docs: "x", fetch: [sentry], args: {}, handler: async (ctx) => { await ctx.fetch("https://sentry.example.com/api/0/projects/"); } });', HEAD, {
      'server/services.ts': 'import { connector } from "@pachca/app-sdk/server";\nexport const sentry = connector({ name: "sentry", hosts: ["sentry.example.com"] });\n',
    });
    expect(r.problems).toEqual([]);
  });
  test('аудитория и подключение свои и из модуля', async () => {
    const r = await lint(
      'import { admins } from "./audiences";\nimport { mail } from "./lib/conn.ts";\nexport const planners = audience({ name: "Планировщики", docs: "Планируют" });\nexport const q = query({ docs: "x", callers: { ui: true }, audiences: [planners, admins], args: {}, handler: async () => 1 });\nexport const a = action({ docs: "x", callers: { ui: true }, fetch: [mail], args: {}, handler: async () => 1 });',
      HEAD,
      {
        'server/audiences.ts': 'import { audience } from "@pachca/app-sdk/server";\nexport const admins = audience({ name: "Админы", docs: "Админы" });\n',
        'server/lib/conn.ts': 'import { connection } from "@pachca/app-sdk/server";\nexport const mail = connection({ host: "api.mail.example", docs: "Почта", key: { header: "Authorization" } });\n',
      }
    );
    expect(r.problems).toEqual([]);
  });
});

describe('предупреждает о лишнем в объявлении', () => {
  const warn = async (code: string, fn: BuiltFunction) => usageWarnings((await lint(code)).usage, { 'm.f': fn });
  test('таблица, скоуп, вызов, хост и файлы не используются', async () => {
    const w = await warn(
      'export const f = action({ docs: "x", pachca: { bot: ["messages:create", "chats:read"] }, fetch: ["a.example.com", "b.example.com"], calls: ["m.q", "m.m"], files: "write", args: {}, handler: async (ctx) => { await ctx.pachca.bot.messages.createMessage({} as never); await ctx.fetch("https://a.example.com/x"); await ctx.runQuery(internal.m.q, {}); await ctx.files.url("x"); } });',
      { kind: 'action', pachca: { bot: ['messages:create', 'chats:read'] }, fetch: ['a.example.com', 'b.example.com'], calls: ['m.q', 'm.m'], files: 'write' }
    );
    expect(w.join('\n')).toMatch(/pachca\.bot chats:read/);
    expect(w.join('\n')).toMatch(/fetch b\.example\.com/);
    expect(w.join('\n')).toMatch(/calls m\.m/);
    expect(w.join('\n')).toMatch(/files: "read"/);
    expect(w.join('\n')).not.toMatch(/messages:create|a\.example\.com|calls m\.q/);
  });
  test('коннектор: хватает одного из его хостов, лишние хосты не называются', async () => {
    const connectors: Record<string, BuiltConnector> = { sentry: { hosts: ['sentry.example.com', 'api.sentry.example.com'] } };
    const fn: BuiltFunction = { kind: 'action', fetch: ['sentry.example.com', 'api.sentry.example.com', 'cdn.example.com'] };
    const code = (url: string) => `export const f = action({ docs: "x", args: {}, handler: async (ctx) => { await ctx.fetch("${url}"); } });`;
    const warnC = async (url: string) => usageWarnings((await lint(code(url))).usage, { 'm.f': fn }, connectors);
    expect(await warnC('https://sentry.example.com/a')).toEqual(['m.f: fetch cdn.example.com объявлено, но не используется: уберите из объявления']);
    expect(await warnC('https://cdn.example.com/a')).toEqual(['m.f: fetch: коннектор sentry объявлен, но его хосты не используются: уберите из объявления']);
  });
  test('запись, которая только читает', async () => {
    const w = await warn('export const f = mutation({ docs: "x", db: { write: ["notes"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").collect() });', { kind: 'mutation', db: { write: ['notes'] } });
    expect(w).toEqual(['m.f: notes только читается: перенесите в db.read']);
  });
  test('выбор из двух ссылок: обе вызываются', async () => {
    const w = await warn('export const f = mutation({ docs: "x", calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.scheduler.runAfter(0, a.f ? internal.m.a : internal.m.b, {}); } });', { kind: 'mutation', calls: ['m.a', 'm.b'] });
    expect(w).toEqual([]);
  });
  test('ctx у хелпера: без предупреждений', async () => {
    const w = await warn('declare function h(c: unknown): Promise<void>;\nexport const f = mutation({ docs: "x", db: { write: ["notes"] }, args: {}, handler: async (ctx) => h(ctx) });', { kind: 'mutation', db: { write: ['notes'] } });
    expect(w).toEqual([]);
  });
  test('ctx у хелпера с типом Ctx: использованы права из типа, остальное лишнее', async () => {
    const other = { 'server/people.ts': 'import type { Ctx } from "../_generated/server";\ntype Db = Ctx<{ db: { read: ["people"] } }>;\nexport async function isMember(ctx: Db, id: string) { return (await ctx.db.query("people").first()) !== null; }\n' };
    const code = 'import { isMember } from "./people";\nconst note = (ctx: Ctx<{ db: { write: ["notes"] }; calls: ["m.q"] }>) => ctx.db.insert("notes", {});\nexport const f = mutation({ docs: "x", db: { write: ["notes", "people"] }, calls: ["m.q", "m.m"], args: {}, handler: async (ctx) => { await isMember(ctx, "1"); await note(ctx); } });';
    const w = usageWarnings((await lint(code, HEAD, other)).usage, { 'm.f': { kind: 'mutation', db: { write: ['notes', 'people'] }, calls: ['m.q', 'm.m'] } });
    expect(w).toEqual(['m.f: people только читается: перенесите в db.read', 'm.f: calls m.m объявлено, но не используется: уберите из объявления']);
  });
  test('db.read объявлена и не используется', async () => {
    const w = await warn('export const f = query({ docs: "x", db: { read: ["notes", "other"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").collect() });', { kind: 'query', db: { read: ['notes', 'other'] } });
    expect(w).toEqual(['m.f: db.read other объявлено, но не используется: уберите из объявления']);
  });
  test('pachca.user объявлен и не используется', async () => {
    const w = await warn('export const f = action({ docs: "x", pachca: { user: ["chats:read"] }, args: {}, handler: async () => 1 });', { kind: 'action', pachca: { user: ['chats:read'] } });
    expect(w).toEqual(['m.f: pachca.user chats:read объявлено, но не используется: уберите из объявления']);
  });
  test('profile:read при profile.getProfile не предупреждает', async () => {
    const w = await warn(
      'export const f = action({ docs: "x", pachca: { user: ["chats:read", "profile:read"] }, args: {}, handler: async (ctx) => { await ctx.pachca.user.chats.listChats(); await ctx.pachca.user.profile.getProfile(); } });',
      { kind: 'action', pachca: { user: ['chats:read', 'profile:read'] } }
    );
    expect(w).toEqual([]);
  });
  test('scheduler.runAt считается использованием calls', async () => {
    const w = await warn('export const f = mutation({ docs: "x", calls: ["m.a"], args: {}, handler: async (ctx) => { await ctx.scheduler.runAt(0, internal.m.a, {}); } });', { kind: 'mutation', calls: ['m.a'] });
    expect(w).toEqual([]);
  });
  const manages = (call: string) => warn(`export const f = mutation({ docs: "x", calls: ["m.a", "m.b"], args: { id: v.number() }, handler: async (ctx, a) => { ${call} } });`, { kind: 'mutation', calls: ['m.a', 'm.b'] });
  test('scheduler.create использует только свою функцию', async () => {
    expect(await manages('await ctx.scheduler.create({ name: "s", as: "bot", run: internal.m.a, args: {}, every: { hours: 1 } });')).toEqual(['m.f: calls m.b объявлено, но не используется: уберите из объявления']);
  });
  test('методы по номеру: чьё расписание, из кода не видно, о calls не предупреждает', async () => {
    for (const call of ['pause(a.id as never)', 'resume(a.id as never)', 'remove(a.id as never)', 'update(a.id as never, { title: "x" })', 'update(a.id as never, { as: "bot", run: internal.m.a, args: {} })']) {
      expect(await manages(`await ctx.scheduler.${call};`), call).toEqual([]);
    }
  });
  test('функции других приложений: по имени, стороне и функции', async () => {
    const apps = { crm: { user: ['deals.list', 'deals.drop'], bot: ['deals.list'] } };
    const code = 'export const f = action({ docs: "x", apps: { crm: { user: ["deals.list", "deals.drop"], bot: ["deals.list"] } }, args: {}, handler: async (ctx) => (await ctx.apps(crm).user.deals.list({})).length });';
    expect(await warn(code, { kind: 'action', apps })).toEqual([
      'm.f: apps.crm.user deals.drop объявлено, но не используется: уберите из объявления',
      'm.f: apps.crm.bot deals.list объявлено, но не используется: уберите из объявления',
    ]);
  });
  test('приложение под другим именем в файле: считается по имени привязки', async () => {
    const code = `import { crm as sales } from "../_generated/apps";
export const f = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async (ctx) => ctx.apps(sales).user.deals.list({}) });`;
    expect(await warn(code, { kind: 'action', apps: { crm: { user: ['deals.list'] } } })).toEqual([]);
  });
  test('функции других приложений в хелпере с типом Ctx', async () => {
    const code = `const deals = (ctx: Ctx<{ apps: { crm: { user: ["deals.list"] } } }>) => ctx.apps(crm).user.deals.list({});
export const f = action({ docs: "x", apps: { crm: { user: ["deals.list", "deals.drop"] } }, args: {}, handler: async (ctx) => deals(ctx) });`;
    expect(await warn(code, { kind: 'action', apps: { crm: { user: ['deals.list', 'deals.drop'] } } })).toEqual(['m.f: apps.crm.user deals.drop объявлено, но не используется: уберите из объявления']);
  });
  test('адрес не виден из кода: о хостах не предупреждает', async () => {
    const w = await warn('export const f = action({ docs: "x", fetch: ["a.example.com"], args: { u: v.string() }, handler: async (ctx, a) => ctx.fetch(a.u as never) });', { kind: 'action', fetch: ['a.example.com'] });
    expect(w).toEqual([]);
  });
});

describe('функции кнопок виджета', () => {
  const head = HEAD.replace('webhook,', 'webhook, widget,');
  const calls = ['m.q', 'm.add', 'm.vote'];
  const widget = (blocks: string) =>
    `export const f = widget({ docs: "x", calls: ["m.q", "m.add", "m.vote"], args: {}, handler: async (ctx) => { await ctx.runQuery(api.m.q, {}); return { blocks: ${blocks} }; } });`;
  const button = (fn: string) => `{ type: "button", text: "x", action: { fn: ${fn}, args: {} } }`;
  const unused = (name: string) => `m.f: calls ${name} объявлено, но не используется: уберите из объявления`;
  const warn = async (code: string, other: Record<string, string> = {}) => usageWarnings((await lint(code, head, other)).usage, { 'm.f': { kind: 'widget', calls } });

  test('ссылка в блоке использована, остальное лишнее', async () => {
    expect(await warn(widget(`[${button('api.m.add')}]`))).toEqual([unused('m.vote')]);
  });
  test('кнопка из хелпера этого и другого файла', async () => {
    const other = { 'server/blocks.ts': `import { api } from "../_generated/api";\nexport const vote = () => (${button('api.m.vote')});\n` };
    const code = `import { vote } from "./blocks";\nconst add = () => (${button('api.m.add')});\n${widget('[add(), vote()]')}`;
    expect(await warn(code, other)).toEqual([]);
  });
  test('ссылка в другой функции не считается', async () => {
    const other = 'export const z = action({ docs: "x", calls: ["m.add"], args: {}, handler: async (ctx) => ctx.runMutation(api.m.add, {}) });';
    expect(await warn(`${other}\n${widget('[]')}`)).toEqual([unused('m.add'), unused('m.vote')]);
  });
  test('функция в кнопке не ставится в очередь', async () => {
    const { trace } = await lint(widget(`[${button('api.m.add')}]`), head);
    expect(trace('m.f')).toEqual({ queue: { bot: [], user: [] }, seen: new Set(['m.q', 'm.add']), hidden: [], cancels: false });
  });
});

describe('от чьего имени функция ставит другие в очередь', () => {
  const f = (body: string) => `export const f = mutation({ docs: "x", callers: { ui: true }, calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { ${body} } });`;
  const create = (as: string, run = 'internal.m.a') => `await ctx.scheduler.create({ name: "s", as: ${as}, run: ${run}, args: {}, every: { hours: 1 } });`;
  const queue = async (code: string, other: Record<string, string> = {}, fn = 'm.f') => (await lint(code, HEAD, other)).trace(fn)?.queue;

  test('runAfter и runAt всегда от бота', async () => {
    expect(await queue(f('await ctx.scheduler.runAfter(0, internal.m.a, {}); await ctx.scheduler.runAt(0, internal.m.b, {});'))).toEqual({ bot: ['m.a', 'm.b'], user: [] });
  });
  test('create по as, выбор из двух ссылок даёт обе', async () => {
    expect(await queue(f(create('"user"')))).toEqual({ bot: [], user: ['m.a'] });
    expect(await queue(f(create('"bot"', 'a.f ? internal.m.a : internal.m.b')))).toEqual({ bot: ['m.a', 'm.b'], user: [] });
    expect(await queue(f(`${create('"user"')} await ctx.scheduler.runAfter(0, internal.m.a, {});`))).toEqual({ bot: ['m.a'], user: ['m.a'] });
  });
  test('update с функцией по as, без функции ничего не ставит', async () => {
    expect(await queue(f('await ctx.scheduler.update(1 as never, { as: "user", run: internal.m.b, args: {} });'))).toEqual({ bot: [], user: ['m.b'] });
    expect(await queue(f('await ctx.scheduler.update(1 as never, { title: "x" });'))).toEqual({ bot: [], user: [] });
  });
  test('as не литералом или без него: ошибка', async () => {
    const without = 'await ctx.scheduler.create({ name: "s", run: internal.m.a, args: {}, every: { hours: 1 } } as never);';
    for (const body of [create('a.f ? "bot" : "user"'), create('"admin"'), create('mode'), without]) {
      const { problems } = await lint(f(body));
      expect(problems.join('\n'), body).toMatch(/as в ctx\.scheduler\.create только литералом прямо в вызове, "bot" или "user"/);
    }
  });
  test('хелперы этого и другого файла, с типом Ctx и без него', async () => {
    const near = `const later = (ctx: Ctx<{ calls: ["m.a"] }>) => ctx.scheduler.runAfter(0, internal.m.a, {});\n${f('await later(ctx);')}`;
    expect(await queue(near)).toEqual({ bot: ['m.a'], user: [] });
    const lib = {
      'server/lib/plan.ts': `import { internal } from "../../_generated/api";\nimport { bot } from "./bot";\nexport async function mine(ctx: { scheduler: any }) { ${create('"user"')} await bot(ctx); }\n`,
      'server/lib/bot.ts': 'import { internal } from "../../_generated/api";\nexport const bot = (x: { scheduler: any }) => x.scheduler.runAfter(0, internal.m.b, {});\n',
    };
    expect(await queue(`import { mine } from "./lib/plan";\n${f('await mine(ctx);')}`, lib)).toEqual({ bot: ['m.b'], user: ['m.a'] });
  });
  test('функция под другим именем и из другого файла', async () => {
    const save = `const save = mutation({ docs: "x", callers: { ui: true }, calls: ["m.a"], args: {}, handler: async (ctx) => { ${create('"user"')} } });`;
    expect(await queue(`${save}\nexport { save as f };`)).toEqual({ bot: [], user: ['m.a'] });
    const lib = { 'server/lib/save.ts': `import { internal } from "../../_generated/api";\nimport { mutation } from "../../_generated/server";\nexport ${save}\n` };
    expect(await queue('export { save as f } from "./lib/save";', lib)).toEqual({ bot: [], user: ['m.a'] });
    expect(await queue('export * from "./lib/save";', lib, 'm.save')).toEqual({ bot: [], user: ['m.a'] });
  });

  const functions: Record<string, BuiltFunction> = { 'm.f': { kind: 'mutation', calls: ['m.a', 'm.b'] }, 'm.a': { kind: 'internalAction' }, 'm.b': { kind: 'internalAction' } };
  const queued = async (code: string) => withQueue(functions, (await lint(code)).trace);

  test('queue кладётся только функциям с calls', async () => {
    const r = await queued(f(`${create('"user"')} await ctx.scheduler.runAfter(0, internal.m.b, {});`));
    expect(r).toEqual({ functions: { ...functions, 'm.f': { ...functions['m.f'], queue: { bot: ['m.b'], user: ['m.a'] } } }, problems: [] });
  });
  test('ctx ушёл в код, который сборка не читает: ошибка называет место и функцию из calls', async () => {
    const { problems } = await queued(`import { plan } from "planner";\n${f(`plan(ctx); ${create('"bot"')}`)}`);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^m\.f: по коду не видно, как вызывается m\.b из calls\. server\/m\.ts:\d+: ctx передан в plan/);
  });
  test('все функции из calls видны или функция работает с номером расписания: без ошибок', async () => {
    const all = `plan(ctx); ${create('"bot"')} ${create('"bot"', 'internal.m.b')}`;
    for (const body of [all, 'plan(ctx); await ctx.scheduler.pause(1 as never);', 'await ctx.scheduler.cancel(1 as never);']) {
      expect((await queued(`import { plan } from "planner";\n${f(body)}`)).problems, body).toEqual([]);
    }
  });
});
