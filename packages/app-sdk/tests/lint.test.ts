// Линтер check: обходы типов, которые он отклоняет, и предупреждения об объявленном, но не использованном.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { lintSources, usageWarnings } from '../src/build/lint.ts';
import type { BuiltFunction } from '../src/manifest.ts';

const root = fileURLToPath(new URL('./.lint/', import.meta.url));
let n = 0;

async function lint(code: string) {
  const dir = join(root, String(n++));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'server'), { recursive: true });
  const head = 'import { connection, v } from "@pachca/app-sdk/server";\nimport { api, internal } from "../_generated/api";\nimport { query, mutation, action, internalAction, webhook, type Ctx } from "../_generated/server";\n';
  writeFileSync(join(dir, 'server/m.ts'), head + code);
  return lintSources(dir, ['server/m.ts']);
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
  ];
  test.each(bad)('%s', async (_, code, re) => {
    const r = await lint(code);
    expect(r.problems.join('\n')).toMatch(re);
  });
});

describe('принимает', () => {
  const ok: [string, string][] = [
    ['обычная функция', 'export const q = query({ docs: "x", callers: { iframe: true }, db: { read: ["notes"] }, args: {}, handler: async (ctx) => ctx.db.query("notes").withIndex("by", (q) => q.eq("a", 1)).collect() });'],
    ['as const в объявлении', 'export const q = query({ docs: "x", callers: { iframe: true } as const, db: { read: ["notes"] } as const, args: {}, handler: async (ctx) => ctx.db.get("notes", 1 as never) });'],
    ['подключение и хост', 'export const mail = connection({ host: "api.mail.example", secret: "MAIL_KEY", header: "Authorization", prefix: "Bearer " });\nexport const a = internalAction({ docs: "x", fetch: [mail, "cdn.example.com"], args: {}, handler: async (ctx) => { await ctx.fetch("https://api.mail.example/send"); await ctx.fetch(`https://cdn.example.com/${1}`); } });'],
    ['ctx хелперу целиком', 'async function load(c: Ctx<{ db: { read: ["notes"] } }>) { return c.db.query("notes").collect(); }\nexport const q = query({ docs: "x", db: { read: ["notes"] }, args: {}, handler: async (ctx) => load(ctx) });'],
    ['вебхук с подписью', 'export const orders = webhook({ docs: "x", signature: { header: "X-Signature", secret: "S" }, id: { json: "data.id" }, calls: ["m.save"], handler: async (ctx, req) => ctx.runMutation(internal.m.save, { body: req.body }) });'],
    ['выбор из двух ссылок', 'export const m = mutation({ docs: "x", callers: { iframe: true }, calls: ["m.a", "m.b"], args: { f: v.boolean() }, handler: async (ctx, a) => { await ctx.scheduler.runAfter(0, a.f ? internal.m.a : internal.m.b, {}); } });'],
    ['ссылки api и internal', 'export const a = action({ docs: "x", callers: { iframe: true }, calls: ["m.q", "m.m"], args: {}, handler: async (ctx) => { await ctx.runQuery(api.m.q, {}); await ctx.scheduler.runAfter(0, internal.m.m, {}); } });'],
  ];
  test.each(ok)('%s', async (_, code) => {
    expect((await lint(code)).problems).toEqual([]);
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
  test('адрес не виден из кода: о хостах не предупреждает', async () => {
    const w = await warn('export const f = action({ docs: "x", fetch: ["a.example.com"], args: { u: v.string() }, handler: async (ctx, a) => ctx.fetch(a.u as never) });', { kind: 'action', fetch: ['a.example.com'] });
    expect(w).toEqual([]);
  });
});
