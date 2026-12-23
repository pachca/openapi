// Линтер check: обходы типов, которые он отклоняет, и предупреждения об объявленном, но не использованном.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { connectedBotProblems, lintSources, scheduledActorWarnings, usageWarnings } from '../src/build/lint.ts';
import type { BuiltConnector, BuiltFunction } from '../src/app.ts';

const root = fileURLToPath(new URL('./.lint/', import.meta.url));
let n = 0;

const HEAD = 'import { audience, bot, connection, connector, v } from "@pachca/app-sdk/server";\nimport { api, internal } from "../_generated/api";\nimport { query, mutation, action, internalAction, webhook, type Ctx } from "../_generated/server";\n';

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
    ['подключение и хост', 'export const mail = connection({ host: "api.mail.example", secret: "MAIL_KEY", header: "Authorization", prefix: "Bearer " });\nexport const a = internalAction({ docs: "x", fetch: [mail, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://api.mail.example/send"); await ctx.fetch(`https://cdn.example.com/${1}`); } });'],
    ['коннектор и хост', 'export const sentry = connector({ name: "sentry", hosts: ["sentry.example.com"], scopes: ["org:read"] });\nexport const a = action({ docs: "x", fetch: [sentry, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://sentry.example.com/api/0/projects/"); await ctx.fetch("https://cdn.example.com/a.png"); } });'],
    ['ctx хелперу целиком', 'async function load(c: Ctx<{ db: { read: ["notes"] } }>) { return c.db.query("notes").collect(); }\nexport const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async (ctx) => load(ctx) });'],
    ['вебхук с подписью', 'export const orders = webhook({ docs: "x", signature: { from: "custom", secret: "S", header: "X-Signature", value: "{hex}" }, id: { json: "data.id" }, calls: ["m.save"], handler: async (ctx, req) => ctx.runMutation(internal.m.save, { body: req.body }) });'],
    ['выбор из двух ссылок', 'export const m = mutation({ docs: "x", callers: { ui: true }, calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.scheduler.runAfter(0, a.f ? internal.m.a : internal.m.b, {}); } });'],
    // ctx хелперу без типа Ctx<…> линтер не проверяет: его цель меньше ошибок, а не безопасность. Обращение хелпера
    // к необъявленному отклонит обёртка ctx в сборке (undeclared), а предупреждений о лишнем у функции нет (escaped)
    ['ctx хелперу без типа', 'function h(c: any) { return c.db.query("other").collect(); }\nexport const q = query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => h(ctx) });'],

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
  test('действие от имени сотрудника в кнопке это не постановка в очередь', async () => {
    const { usage } = await lint(widget(`[${button('api.m.add')}]`), head);
    expect(scheduledActorWarnings(usage, { 'm.f': { kind: 'widget', calls }, 'm.add': { kind: 'action', pachca: { user: ['chats:read'] } } })).toEqual([]);
  });
});

describe('предупреждает о сотруднике в планировщике', () => {
  const connectors: Record<string, BuiltConnector> = { sentry: { hosts: ['sentry.example.com', 'api.sentry.example.com'] } };
  const plan = (call: string) => `export const f = mutation({ docs: "x", calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { ${call} } });`;
  const warn = async (code: string, a: BuiltFunction, b: BuiltFunction = { kind: 'internalAction' }) =>
    scheduledActorWarnings((await lint(code)).usage, { 'm.f': { kind: 'mutation', calls: ['m.a', 'm.b'] }, 'm.a': a, 'm.b': b }, connectors);
  const after = plan('await ctx.scheduler.runAfter(0, api.m.a, {});');

  test('коннектор и pachca.user', async () => {
    expect(await warn(after, { kind: 'action', pachca: { user: ['chats:read'] }, fetch: ['sentry.example.com', 'api.sentry.example.com'] })).toEqual([
      'm.f: ставит в очередь m.a, а ей нужен сотрудник (pachca.user, коннектор sentry): в задании его нет, такие запросы откажут',
    ]);
  });
  test('runAt и выбор из двух ссылок', async () => {
    const w = await warn(plan('await ctx.scheduler.runAt(0, a.f ? api.m.a : internal.m.b, {});'), { kind: 'action', pachca: { user: ['chats:read'] } });
    expect(w).toHaveLength(1);
    expect(w[0]).toContain('m.a, а ей нужен сотрудник (pachca.user)');
  });
  test('постановка в хелпере с типом Ctx', async () => {
    const code = `const later = (ctx: Ctx<{ calls: ["m.a"] }>) => ctx.scheduler.runAfter(0, api.m.a, {});\n${plan('await later(ctx);')}`;
    expect(await warn(code, { kind: 'action', fetch: ['sentry.example.com'] })).toHaveLength(1);
  });
  test('действие без сотрудника и одна отмена задания: без предупреждений', async () => {
    expect(await warn(after, { kind: 'action', pachca: { bot: ['messages:create'] }, fetch: ['cdn.example.com'] })).toEqual([]);
    expect(await warn(plan('await ctx.scheduler.cancel("1" as never);'), { kind: 'action', fetch: ['sentry.example.com'] })).toEqual([]);
  });
});

describe('подключённые боты', () => {
  const BOT = 'export const reports = bot({ name: "reporter", scopes: ["messages:create", "chats:read"] });\n';
  const run = (body: string, as = '{ reporter: ["messages:create"] }') =>
    `export const f = action({ docs: "x", callers: { ui: true }, pachca: { as: ${as} }, args: { m: v.string() }, handler: async (ctx, a) => { ${body} } });`;
  const SEND = 'await ctx.pachca.as(reports).messages.createMessage({} as never);';
  const fn = (as: Record<string, string[]>): Record<string, BuiltFunction> => ({ 'm.f': { kind: 'action', pachca: { as } } });
  const text = async (code: string, other: Record<string, string> = {}) => (await lint(code, HEAD, other)).problems.join('\n');
  /** Недостающее и лишнее у функции `m.f` с объявлением `as`. */
  const rights = async (code: string, as: Record<string, string[]>, other: Record<string, string> = {}) => {
    const r = await lint(code, HEAD, other);
    expect(r.problems).toEqual([]);
    return { missing: connectedBotProblems(r.usage, fn(as)), extra: usageWarnings(r.usage, fn(as)) };
  };

  test.each([
    ['бот не литералом', 'const name = "reporter";\nexport const reports = bot({ name, scopes: ["messages:create"] });', /bot\(\{\.\.\.\}\) только литералами/],
    ['скоупы бота из переменной', 'const s = ["messages:create"] as const;\nexport const reports = bot({ name: "reporter", scopes: s });', /bot\(\{\.\.\.\}\) только литералами/],
    ['бот не экспортом', `const reports = bot({ name: "reporter", scopes: ["messages:create"] });\n${run(SEND)}`, /подключённого бота объявляйте экспортом модуля server/],
    ['бот внутри списка', 'export const all = [bot({ name: "reporter", scopes: ["messages:create"] })];', /подключённого бота объявляйте экспортом модуля server/],
    ['pachca.as из переменной', `${BOT}const as = { reporter: ["messages:create"] } as const;\n${run(SEND, 'as')}`, /pachca только литералом/],
    ['ctx.pachca.as значением', `${BOT}${run('const as = ctx.pachca.as; await as(reports).messages.createMessage({} as never);')}`, /ctx\.pachca\.as вызывайте методом как есть/],
    ['клиент бота в переменной', `${BOT}${run('const r = ctx.pachca.as(reports); await r.messages.createMessage({} as never);')}`, /ctx\.pachca\.as\(reports\) вызывайте методом как есть .*не берите значением/],
    ['раздел клиента бота значением', `${BOT}${run('const m = ctx.pachca.as(reports).messages; await m.createMessage({} as never);')}`, /ctx\.pachca\.as\(reports\)\.messages вызывайте методом как есть/],
    ['вычисляемый метод бота', `${BOT}${run('await ctx.pachca.as(reports).messages[a.m as "createMessage"]({} as never);')}`, /вычисляемый доступ к ctx/],
    ['бот объектом вместо переменной', run('await ctx.pachca.as({ kind: "bot", name: "reporter", scopes: [] }).messages.createMessage({} as never);'), /в ctx\.pachca\.as только переменная с bot/],
    ['бот из аргумента', run('await ctx.pachca.as(a.m as never).messages.createMessage({} as never);'), /в ctx\.pachca\.as только переменная с bot/],
    ['переменная не бот', `const fake = { kind: "bot", name: "reporter", scopes: [] } as never;\n${run('await ctx.pachca.as(fake).messages.createMessage({} as never);')}`, /fake не подключённый бот/],
  ] as [string, string, RegExp][])('отклоняет: %s', async (_, code, re) => {
    expect(await text(code)).toMatch(re);
  });

  test('отклоняет: бот объявлен в server/lib, импорт не бота', async () => {
    expect(await text(`import { reports } from "./lib/bots";\n${run(SEND)}`, {
      'server/lib/bots.ts': 'import { bot } from "@pachca/app-sdk/server";\nexport const reports = bot({ name: "reporter", scopes: ["messages:create"] });\n',
    })).toMatch(/server\/lib\/bots\.ts.*подключённого бота объявляйте экспортом модуля server/);
    expect(await text(`import { reports } from "./lib/cfg";\n${run(SEND)}`, { 'server/lib/cfg.ts': 'export const reports = { name: "reporter" };\n' })).toMatch(/reports не подключённый бот/);
  });

  test('имя бота берётся из bot(), а не из имени переменной: свой бот, export { } и импорт под другим именем', async () => {
    const clean = { missing: [], extra: [] };
    expect(await rights(BOT + run(SEND), { reporter: ['messages:create'] })).toEqual(clean);
    expect(await rights(`const reports = bot({ name: "reporter", scopes: ["messages:create"] });\nexport { reports };\n${run(SEND)}`, { reporter: ['messages:create'] })).toEqual(clean);
    const bots = { 'server/bots.ts': `import { bot } from "@pachca/app-sdk/server";\n${BOT}` };
    expect(await rights(`import { reports } from "./bots";\n${run(SEND)}`, { reporter: ['messages:create'] }, bots)).toEqual(clean);
    expect(await rights(`import { reports as r } from "./bots.ts";\n${run('await ctx.pachca.as(r).messages.createMessage({} as never);')}`, { reporter: ['messages:create'] }, bots)).toEqual(clean);
  });

  test('недостающее право: метод без скоупа, файловый метод, бота нет в объявлении', async () => {
    const body = `${SEND} await ctx.pachca.as(reports).chats.listChats(); await ctx.pachca.as(reports).uploadFile("x");`;
    expect((await rights(BOT + run(body), { reporter: ['messages:create'] })).missing).toEqual(['m.f: добавьте "chats:read", "uploads:write" в pachca.as.reporter объявления функции']);
    expect((await rights(BOT + run(SEND), { duty: ['chats:read'] })).missing).toEqual(['m.f: подключённого бота reporter нет в объявлении: добавьте pachca.as.reporter со скоупами ["messages:create"]']);
    // Скоуп бота приложения подключённому не подходит
    const r = await lint(BOT + run(SEND));
    expect(connectedBotProblems(r.usage, { 'm.f': { kind: 'action', pachca: { bot: ['messages:create'] } } })).toHaveLength(1);
  });

  test('лишнее право: скоуп без вызова, бот без вызова', async () => {
    const { extra } = await rights(BOT + run(SEND), { duty: ['chats:read'], reporter: ['messages:create', 'chats:read'] });
    expect(extra).toEqual([
      'm.f: pachca.as.duty chats:read объявлено, но не используется: уберите из объявления',
      'm.f: pachca.as.reporter chats:read объявлено, но не используется: уберите из объявления',
    ]);
  });

  test('хелпер с типом Ctx: права бота из типа', async () => {
    const helper = `async function post(c: Ctx<{ pachca: { as: { reporter: ["messages:create"] } } }>) { await c.pachca.as(reports).messages.createMessage({} as never); }\n`;
    const code = BOT + helper + run('await post(ctx);');
    expect(await rights(code, { reporter: ['messages:create'] })).toEqual({ missing: [], extra: [] });
    expect((await rights(code, { reporter: ['messages:create', 'chats:read'] })).extra).toEqual(['m.f: pachca.as.reporter chats:read объявлено, но не используется: уберите из объявления']);
    expect((await rights(code, { duty: ['chats:read'] })).missing).toHaveLength(1);
  });
});
