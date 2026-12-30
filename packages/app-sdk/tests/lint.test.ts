// Линтер check: обходы типов, которые он отклоняет, и предупреждения об объявленном, но не использованном.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { lintSources, missingHosts, missingScopes, usageWarnings } from '../src/build/lint.ts';
import { problemText } from '../src/problems.ts';
import type { BuiltConnector, BuiltFunction } from '../src/app.ts';

/** Предупреждения текстом, без места в файле. */
const warningsOf = (...args: Parameters<typeof usageWarnings>) => usageWarnings(...args).map((p) => problemText(p));

const root = fileURLToPath(new URL('./.lint/', import.meta.url));
let n = 0;

const HEAD = 'import { audience, bot, connection, connector, v } from "@pachca/app-sdk/server";\nimport { api, internal } from "../_generated/api"; import { crmApp as crm } from "../apps";\nimport { query, mutation, action, job, webhook, pachcaEvent, type Ctx } from "../_generated/server";\n';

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
    ['calls из переменной', 'const c = ["m.q"] as const;\nexport const a = action({ docs: "x", calls: c, args: {}, handler: async () => 1 });', /calls это список функций приложения ссылками/],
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
    ['ссылка в планировщик из переменной', 'export const m = mutation({ docs: "x", calls: ["m.a"], args: { r: v.string() }, handler: async (ctx, a) => ctx.schedules.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: a.r as never, args: {} }) });', /в ctx\.schedules\.create пишите объект целиком/],
    ['исполнитель расписания из переменной', 'export const m = mutation({ docs: "x", schedules: { user: [internal.m.a] }, args: { as: v.string() }, handler: async (ctx, a) => ctx.schedules.create({ name: "x", as: a.as as "user", delay: 0, handler: internal.m.a, args: {} }) });', /в ctx\.schedules\.create пишите объект целиком/],
    ['правка расписания из переменной', 'export const m = mutation({ docs: "x", schedules: { user: [internal.m.a] }, args: {}, handler: async (ctx) => { const rule = {} as never; await ctx.schedules.update("s-1", rule); } });', /в ctx\.schedules\.update пишите объект целиком/],
    ['задания расписаний из переменной', 'const jobs = [internal.m.a] as const;\nexport const m = mutation({ docs: "x", schedules: { bot: jobs }, args: {}, handler: async () => 1 });', /schedules это \{ list: true \}/],
    ['тип события первым аргументом', 'export const e = pachcaEvent("button.click", { docs: "x", handler: async () => {} } as never);', /тип события пишут в match, pachcaEvent\(\{ docs, match: \{ event: "button\.click" \}, handler \}\)/],
    ['тип задания из переменной', 'const t = "action" as const;\nexport const j = job({ docs: "x", type: t, args: {}, handler: async () => 1 });', /type только литералом/],
    ['шаги из переменной', 'const steps = {};\nexport const j = job({ docs: "x", type: "action", returns: v.null(), args: {}, handler: async () => null, steps });', /steps пишется объектом прямо в объявлении/],
    ['шаг из переменной', 'const save = { docs: "x", type: "mutation", args: {}, handler: async () => null } as const;\nexport const j = job({ docs: "x", type: "action", returns: v.null(), args: {}, handler: async () => null, steps: { save } });', /шаг задания пишется объектом прямо в steps/],
    ['таблицы шага из переменной', 'const db = { write: ["notes"] } as const;\nexport const j = job({ docs: "x", type: "action", returns: v.null(), args: {}, handler: async () => null, steps: { save: { docs: "x", type: "mutation", db: db, args: {}, handler: async () => null } } });', /server\/m\.ts:5: db только литералом/],
    ['обработчик не функцией', 'const run = async () => 1;\nexport const j = job({ docs: "x", type: "action", args: {}, handler: run });', /handler пишется функцией прямо в объявлении/],
    ['вложенное задание из переменной', 'const next = internal.m.a;\nexport const j = job({ docs: "x", type: "action", calls: [internal.m.a], args: {}, handler: async (ctx) => ctx.job.call(next, {}) });', /задание в ctx\.job\.call только как есть/],
    ['ctx.job значением', 'export const j = job({ docs: "x", type: "action", args: {}, handler: async (ctx) => { const { id } = ctx.job; return id; } });', /ctx\.job вызывайте методом как есть/],
    ['бот не литералом', 'const name = "quiz";\nexport const quiz = bot({ name, scopes: ["chats:read"] });', /bot\(\{\.\.\.\}\) только литералами/],
    ['подключённый бот в переменной', 'export const quiz = bot({ name: "quiz", scopes: ["chats:read"] });\nexport const a = action({ docs: "x", pachca: { as: { quiz: ["chats:read"] } }, args: {}, handler: async (ctx) => { const q = ctx.pachca.as(quiz); return q.chats.listChats({}); } });', /ctx\.pachca\.as вызывайте одним выражением до метода/],
    ['в ctx.pachca.as не бот', 'const quiz = { name: "quiz" };\nexport const a = action({ docs: "x", pachca: { as: { quiz: ["chats:read"] } }, args: {}, handler: async (ctx) => ctx.pachca.as(quiz as never).chats.listChats({}) });', /одним выражением до метода|quiz не бот/],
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
    ['другие приложения из переменной', 'const m = { user: [crm.deals.list] } as const;\nexport const a = action({ docs: "x", apps: m, args: {}, handler: async () => 1 });', /apps это функции других приложений ссылками из apps\.ts/],
    ['другое приложение по имени', 'export const a = action({ docs: "x", apps: { crm: { user: ["deals.list"] } }, args: {}, handler: async () => 1 });', /apps это функции других приложений ссылками из apps\.ts/],
    ['имя другого приложения из аргумента', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: { n: v.string() }, handler: async (ctx, a) => ctx.apps({ kind: "app", name: a.n as "crm" }).user.deals.list({}) });', /server\/m\.ts:4:.*ctx\.apps вызывайте одним выражением до функции/],
    ['другое приложение в переменной', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: {}, handler: async (ctx) => { const c = ctx.apps(crm); return c.user.deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['модуль другого приложения в переменной', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: {}, handler: async (ctx) => { const { deals } = ctx.apps(crm).user; return deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['функция другого приложения вычислена', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: { f: v.string() }, handler: async (ctx, a) => ctx.apps(crm).user.deals[a.f as "list"]({}) });', /ctx\.apps вызывайте одним выражением/],
    ['ctx.apps значением', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: {}, handler: async (ctx) => { const apps = ctx.apps; return apps(crm).user.deals.list({}); } });', /ctx\.apps вызывайте одним выражением/],
    ['другое приложение строкой', 'export const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: {}, handler: async (ctx) => ctx.apps("crm" as never).user.deals.list({}) });', /приложение это переменная из apps\.ts: ctx\.apps\(metabaseApp\)/],
    ['одноимённый файл в папке сервера', 'import { salesApp } from "./apps";\nexport const a = action({ docs: "x", apps: { user: [salesApp.deals.list] }, args: {}, handler: async (ctx) => ctx.apps(salesApp).user.deals.list({}) });', /приложение это переменная из apps\.ts/],
    ['другое приложение не из apps.ts', 'const sales = { kind: "app", name: "crm" } as const;\nexport const a = action({ docs: "x", apps: { user: [crm.deals.list] }, args: {}, handler: async (ctx) => ctx.apps(sales).user.deals.list({}) });', /приложение это переменная из apps\.ts/],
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
  test('строители через import * as', async () => {
    const r = await lint('export const q = s.query({ docs: "x", callers: { ui: true }, args: {}, handler: async () => 1 });', 'import * as s from "../_generated/server";\n');
    expect(r.problems.join('\n')).toMatch(/вызывайте query\(\{…\}\) прямо/);
  });
});

describe('принимает', () => {
  const ok: [string, string][] = [
    ['обычная функция', 'export const q = query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").withIndex("by", (q) => q.eq("a", 1)).collect() });'],
    ['as const в объявлении', 'export const q = query({ docs: "x", callers: { ui: true } as const, db: { read: ["notes"] } as const, args: {}, handler: async (ctx) => ctx.db.get("notes", 1 as never) });'],
    ['подключение и хост', 'export const mail = connection({ host: "api.mail.example", secret: "MAIL_KEY", header: "Authorization", prefix: "Bearer " });\nexport const a = job({ docs: "x", fetch: [mail, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://api.mail.example/send"); await ctx.fetch(`https://cdn.example.com/${1}`); } });'],
    ['коннектор и хост', 'export const sentry = connector({ name: "sentry", hosts: ["sentry.example.com"], scopes: ["org:read"] });\nexport const a = action({ docs: "x", fetch: [sentry, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://sentry.example.com/api/0/projects/"); await ctx.fetch("https://cdn.example.com/a.png"); } });'],
    ['ctx хелперу целиком', 'async function load(c: Ctx<{ db: { read: ["notes"] } }>) { return c.db.query("notes").collect(); }\nexport const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async (ctx) => load(ctx) });'],
    ['вебхук с подписью', 'export const orders = webhook({ docs: "x", signature: { from: "custom", secret: "S", header: "X-Signature", value: "{hex}" }, id: { json: "data.id" }, calls: ["m.save"], handler: async (ctx, req) => ctx.runMutation(internal.m.save, { body: req.body }) });'],
    ['выбор из двух ссылок', 'export const m = mutation({ docs: "x", callers: { ui: true }, schedules: { bot: [internal.m.a, internal.m.b] }, args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.schedules.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: a.f ? internal.m.a : internal.m.b, args: {} }); } });'],
    ['функция другого приложения одним выражением', 'export const a = action({ docs: "x", callers: { ui: true }, apps: { user: [crm.deals.list], bot: [crm.deals.sync] }, args: {}, handler: async (ctx) => { await ctx.apps(crm).bot.deals.sync({ day: "2026-12-02" }, { idempotencyKey: "k" }); return ctx.apps(crm).user.deals.list({}); } });'],
    // ctx хелперу без типа Ctx<…> линтер не проверяет: его цель меньше ошибок, а не безопасность. Обращение хелпера
    // к необъявленному отклонит обёртка ctx в сборке (undeclared), а предупреждений о лишнем у функции нет (escaped)
    ['ctx хелперу без типа', 'function h(c: any) { return c.db.query("other").collect(); }\nexport const q = query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => h(ctx) });'],

    ['ссылки api и internal', 'export const a = action({ docs: "x", callers: { ui: true }, calls: ["m.q"], schedules: { bot: ["m.m"] }, args: {}, handler: async (ctx) => { await ctx.runQuery(api.m.q, {}); await ctx.schedules.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.m.m, args: {} }); } });'],
    ['задание с шагами', 'export const j = job({ docs: "x", type: "action", returns: v.null(), calls: [internal.m.a], apps: { user: [crm.deals.sync] }, args: {}, handler: async (ctx) => { if (ctx.job.attempt > 1) return ctx.job.call(internal.m.a, {}); return ctx.job.next("save", { sum: ctx.job.call(ctx.apps(crm).user.deals.sync, {}) }); }, steps: { save: { docs: "x", type: "mutation", db: { write: ["notes"] }, args: { sum: v.number() }, handler: async (ctx, a) => { await ctx.db.insert("notes", a); return null; } } } });'],
    ['условие события', 'export const e = pachcaEvent({ docs: "x", match: { event: "button.click", data: "join" }, calls: [internal.m.save], handler: async (ctx, event) => ctx.runMutation(internal.m.save, { user: event.user_id }) });'],
    ['подключённый бот', 'export const quiz = bot({ name: "quiz", scopes: ["chats:read"] });\nexport const a = action({ docs: "x", pachca: { as: { quiz: ["chats:read"] } }, args: {}, handler: async (ctx) => ctx.pachca.as(quiz).chats.listChats({}) });'],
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

test('отказ с code через throw: предупреждение, сбой без code не трогает', async () => {
  const r = await lint('export const q = query({ docs: "x", args: {}, handler: async () => {\n  if (1) throw { code: "taken", message: "Занято" };\n  if (2) throw Object.assign(new Error("Занято"), { code: "taken" });\n  throw new Error("сбой");\n} });');
  expect(r.warnings.map((w) => w.split(':')[1])).toEqual(['5', '6']);
  expect(r.warnings[0]).toContain('return err({ code, message })');
});

describe('предупреждает о лишнем в объявлении', () => {
  const warn = async (code: string, fn: BuiltFunction) => warningsOf((await lint(code)).usage, { 'm.f': fn });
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
  test('файлы: saveFile пишет, uploadFile читает', async () => {
    const files = (call: string, files: 'read' | 'write') =>
      warn(`export const f = action({ docs: "x", files: "${files}", args: {}, handler: async (ctx) => { await ctx.pachca.bot.${call}; } });`, { kind: 'action', files });
    expect(await files('saveFile({ id: 1 })', 'write')).toEqual([]);
    expect(await files('uploadFile(id)', 'read')).toEqual([]);
    expect(await files('uploadFile(id)', 'write')).toEqual(['m.f: файлы только читаются: files: "read"']);
  });
  test('коннектор: хватает одного из его хостов, лишние хосты не называются', async () => {
    const connectors: Record<string, BuiltConnector> = { sentry: { hosts: ['sentry.example.com', 'api.sentry.example.com'] } };
    const fn: BuiltFunction = { kind: 'action', fetch: ['sentry.example.com', 'api.sentry.example.com', 'cdn.example.com'] };
    const code = (url: string) => `export const f = action({ docs: "x", args: {}, handler: async (ctx) => { await ctx.fetch("${url}"); } });`;
    const warnC = async (url: string) => warningsOf((await lint(code(url))).usage, { 'm.f': fn }, connectors);
    expect(await warnC('https://sentry.example.com/a')).toEqual(['m.f: fetch cdn.example.com объявлено, но не используется: уберите из объявления']);
    expect(await warnC('https://cdn.example.com/a')).toEqual(['m.f: fetch: коннектор sentry объявлен, но его хосты не используются: уберите из объявления']);
  });
  test('запись, которая только читает', async () => {
    const w = await warn('export const f = mutation({ docs: "x", db: { write: ["notes"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").collect() });', { kind: 'mutation', db: { write: ['notes'] } });
    expect(w).toEqual(['m.f: notes только читается: перенесите в db.read']);
  });
  test('выбор из двух ссылок: обе вызываются', async () => {
    const w = await warn('export const f = mutation({ docs: "x", schedules: { bot: [internal.m.a, internal.m.b] }, args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.schedules.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: a.f ? internal.m.a : internal.m.b, args: {} }); } });', { kind: 'mutation', schedules: { bot: ['m.a', 'm.b'] } });
    expect(w).toEqual([]);
  });
  test('ctx у хелпера: без предупреждений', async () => {
    const w = await warn('declare function h(c: unknown): Promise<void>;\nexport const f = mutation({ docs: "x", db: { write: ["notes"] }, args: {}, handler: async (ctx) => h(ctx) });', { kind: 'mutation', db: { write: ['notes'] } });
    expect(w).toEqual([]);
  });
  test('ctx у хелпера с типом Ctx: использованы права из типа, остальное лишнее', async () => {
    const other = { 'server/people.ts': 'import type { Ctx } from "../_generated/server";\ntype Db = Ctx<{ db: { read: ["people"] } }>;\nexport async function isMember(ctx: Db, id: string) { return (await ctx.db.query("people").first()) !== null; }\n' };
    const code = 'import { isMember } from "./people";\nconst note = (ctx: Ctx<{ db: { write: ["notes"] }; calls: [typeof internal.m.q] }>) => ctx.db.insert("notes", {});\nexport const f = mutation({ docs: "x", db: { write: ["notes", "people"] }, calls: ["m.q", "m.m"], args: {}, handler: async (ctx) => { await isMember(ctx, "1"); await note(ctx); } });';
    const w = warningsOf((await lint(code, HEAD, other)).usage, { 'm.f': { kind: 'mutation', db: { write: ['notes', 'people'] }, calls: ['m.q', 'm.m'] } });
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
  test('расписания: задания по исполнителю и чтение', async () => {
    const code = 'export const f = mutation({ docs: "x", schedules: { list: true, user: [internal.m.a], bot: [internal.m.a, internal.m.b] }, args: {}, handler: async (ctx) => { await ctx.schedules.create({ name: "x", as: "bot", at: 0, handler: internal.m.a, args: {} }); await ctx.schedules.update("s-1", { name: "x", as: "bot", delay: 0, handler: "m.a", args: {} }); } });';
    expect(await warn(code, { kind: 'mutation', schedules: { list: true, user: ['m.a'], bot: ['m.a', 'm.b'] } })).toEqual([
      'm.f: schedules.list объявлено, но не используется: уберите из объявления',
      'm.f: schedules.user m.a объявлено, но не используется: уберите из объявления',
      'm.f: schedules.bot m.b объявлено, но не используется: уберите из объявления',
    ]);
  });
  test('get читает расписания так же, как list', async () => {
    const code = 'export const f = query({ docs: "x", schedules: { list: true }, args: { id: v.string() }, handler: async (ctx, { id }) => ctx.schedules.get(id, internal.m.a) });';
    expect(await warn(code, { kind: 'query', schedules: { list: true } })).toEqual([]);
  });
  test('задание с шагами: права считаются у каждого обработчика, вложенные задания использованы', async () => {
    const code = `export const f = job({ docs: "x", type: "action", returns: v.null(), calls: [internal.m.a, internal.m.b], apps: { user: [crm.deals.sync] }, args: {},
  handler: async (ctx) => ctx.job.next("save", { a: ctx.job.call(ctx.apps(crm).user.deals.sync, {}) }),
  steps: {
    save: { docs: "x", type: "mutation", db: { write: ["notes"] }, calls: [internal.m.a], args: {}, handler: async (ctx) => ctx.job.call(internal.m.a, {}) },
    wait: { docs: "x", type: "action", args: {}, handler: async () => null },
  } });`;
    const fn: BuiltFunction = {
      kind: 'job', type: 'action', calls: ['m.a', 'm.b'], apps: { crm: { user: ['deals.sync'] } },
      steps: { save: { type: 'mutation', db: { write: ['notes'] }, calls: ['m.a'] }, wait: { type: 'action' } },
    };
    expect(await warn(code, fn)).toEqual([
      'm.f: calls m.a объявлено, но не используется: уберите из объявления',
      'm.f: calls m.b объявлено, но не используется: уберите из объявления',
      'm.f, шаг save: db.write notes объявлено, но не используется: уберите из объявления',
    ]);
  });
  test('права подключённого бота', async () => {
    const code = 'export const quizBot = bot({ name: "quiz", scopes: ["chats:read", "messages:create"] });\nexport const f = action({ docs: "x", pachca: { as: { quiz: ["chats:read", "messages:create"] } }, args: {}, handler: async (ctx) => ctx.pachca.as(quizBot).chats.listChats({}) });';
    expect(await warn(code, { kind: 'action', pachca: { as: { quiz: ['chats:read', 'messages:create'] } } })).toEqual(['m.f: pachca.as.quiz messages:create объявлено, но не используется: уберите из объявления']);
  });
  test('функции других приложений: по имени, стороне и функции', async () => {
    const apps = { crm: { user: ['deals.list', 'deals.drop'], bot: ['deals.list'] } };
    const code = 'export const f = action({ docs: "x", apps: { user: [crm.deals.list, crm.deals.drop], bot: [crm.deals.list] }, args: {}, handler: async (ctx) => (await ctx.apps(crm).user.deals.list({})).length });';
    expect(await warn(code, { kind: 'action', apps })).toEqual([
      'm.f: apps.crm.user deals.drop объявлено, но не используется: уберите из объявления',
      'm.f: apps.crm.bot deals.list объявлено, но не используется: уберите из объявления',
    ]);
  });
  test('приложение под другим именем в файле: считается по имени привязки', async () => {
    const code = `import { crmApp as sales } from "../apps";
export const f = action({ docs: "x", apps: { user: [sales.deals.list] }, args: {}, handler: async (ctx) => ctx.apps(sales).user.deals.list({}) });`;
    expect(await warn(code, { kind: 'action', apps: { crm: { user: ['deals.list'] } } })).toEqual([]);
  });
  test('функции других приложений в хелпере с типом Ctx', async () => {
    const code = `const deals = (ctx: Ctx<{ apps: { user: [typeof crm.deals.list] } }>) => ctx.apps(crm).user.deals.list({});
export const f = action({ docs: "x", apps: { user: [crm.deals.list, crm.deals.drop] }, args: {}, handler: async (ctx) => deals(ctx) });`;
    expect(await warn(code, { kind: 'action', apps: { crm: { user: ['deals.list', 'deals.drop'] } } })).toEqual(['m.f: apps.crm.user deals.drop объявлено, но не используется: уберите из объявления']);
  });
  test('адрес не виден из кода: о хостах не предупреждает', async () => {
    const w = await warn('export const f = action({ docs: "x", fetch: ["a.example.com"], args: { u: v.string() }, handler: async (ctx, a) => ctx.fetch(a.u as never) });', { kind: 'action', fetch: ['a.example.com'] });
    expect(w).toEqual([]);
  });
});

test('http.fetch на хост не из объявления обработчика: место вызова и что добавить', async () => {
  const call = (url: string) => `ctx.job.next("save", { reply: ctx.job.call(http.fetch, { url: ${url} }) })`;
  const code = `export const f = job({ docs: "x", type: "action", returns: v.null(), args: {}, handler: async (ctx) => ${call('"https://other.example.com/x"')},
  steps: {
    save: { docs: "x", type: "action", args: {}, handler: async (ctx) => ${call('"https://api.example.com/x"')} },
    any: { docs: "x", type: "action", args: { url: v.string() }, handler: async (ctx, { url }) => ${call('url')} },
  } });`;
  const fetch = ['api.example.com'];
  const { usage } = await lint(code);
  expect(missingHosts(usage, { 'm.f': { kind: 'job', type: 'action', fetch, steps: { save: { type: 'action', fetch }, any: { type: 'action', fetch } } } })).toEqual([
    'server/m.ts:4: m.f: хоста other.example.com нет в fetch, добавьте его в объявление: fetch: ["other.example.com"]',
  ]);
});

describe('методы Пачки без права в объявлении', () => {
  const missing = async (code: string, fn: BuiltFunction, other: Record<string, string> = {}) => missingScopes((await lint(code, HEAD, other)).usage, { 'm.f': fn });
  test('место, исполнитель и готовая строка объявления', async () => {
    const code = `export const f = action({ docs: "x", pachca: { bot: ["messages:create"] }, args: {}, handler: async (ctx) => {
  await ctx.pachca.bot.messages.createMessage({});
  await ctx.pachca.bot.chats.listChats({});
  await ctx.pachca.user.profile.getProfile();
} });`;
    expect(await missing(code, { kind: 'action', pachca: { bot: ['messages:create'] } })).toEqual([
      'server/m.ts:6: m.f: боту приложения не хватает права chats:read, объявите pachca: { bot: ["messages:create", "chats:read"] }',
      'server/m.ts:7: m.f: вызову от имени сотрудника не хватает права profile:read, объявите pachca: { user: ["profile:read"] }',
    ]);
    expect(await missing(code, { kind: 'action', pachca: { bot: ['messages:create', 'chats:read'], user: ['chats:read'] } })).toEqual([]);
  });
  test('шаг задания и хелпер с типом Ctx', async () => {
    const code = `import { notify } from "./notify";
export const f = job({ docs: "x", type: "action", returns: v.null(), args: {}, handler: async (ctx) => ctx.job.next("tell", {}), steps: {
  tell: { docs: "x", type: "action", args: {}, handler: async (ctx) => {
    await notify(ctx);
    return null;
  } },
} });`;
    const other = { 'server/notify.ts': 'import type { Ctx } from "../_generated/server";\nexport const notify = (ctx: Ctx<{ pachca: { bot: ["messages:create"] } }>) => ctx.pachca.bot.messages.createMessage({});\n' };
    expect(await missing(code, { kind: 'job', type: 'action', steps: { tell: { type: 'action' } } }, other)).toEqual([
      'server/m.ts:7: m.f, шаг tell: боту приложения не хватает права messages:create, объявите pachca: { bot: ["messages:create"] }',
    ]);
  });
  test('подключённый бот из другого файла', async () => {
    const code = 'import { quizBot } from "./bots";\nexport const f = action({ docs: "x", args: {}, handler: async (ctx) => ctx.pachca.as(quizBot).messages.createMessage({}) });';
    const other = { 'server/bots.ts': 'import { bot } from "@pachca/app-sdk/server";\nexport const quizBot = bot({ name: "quiz", scopes: ["messages:create"] });\n' };
    expect(await missing(code, { kind: 'action' }, other)).toEqual(['server/m.ts:5: m.f: боту quiz не хватает права messages:create, объявите pachca: { as: { quiz: ["messages:create"] } }']);
  });
});

describe('функции кнопок виджета', () => {
  const head = HEAD.replace('webhook,', 'webhook, widget,');
  const calls = ['m.q', 'm.add', 'm.vote'];
  const widget = (blocks: string) =>
    `export const f = widget({ docs: "x", calls: ["m.q", "m.add", "m.vote"], args: {}, handler: async (ctx) => { await ctx.runQuery(api.m.q, {}); return { blocks: ${blocks} }; } });`;
  const button = (fn: string) => `{ type: "button", text: "x", action: { fn: ${fn}, args: {} } }`;
  const unused = (name: string) => `m.f: calls ${name} объявлено, но не используется: уберите из объявления`;
  const warn = async (code: string, other: Record<string, string> = {}) => warningsOf((await lint(code, head, other)).usage, { 'm.f': { kind: 'widget', calls } });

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
  test('действие от имени сотрудника в кнопке это не постановка в очередь', async () => {
    const { usage } = await lint(widget(`[${button('api.m.add')}]`), head);
    expect(warningsOf(usage, { 'm.f': { kind: 'widget', calls: ['m.add'] }, 'm.add': { kind: 'action', pachca: { user: ['chats:read'] } } })).toEqual([]);
  });
});
