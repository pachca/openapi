// Типы объявлений, которых нет в каталоге прав (contract/rights.json): литералы подключений, ответ ctx.fetch, вебхуки и
// события, хосты браузера. Проверяет tsc --noEmit.
import { defineBrowser } from "../../src/browser.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { audience, connection, createFunctions, defineSchema, defineTable, doc, v, type Doc, type Validator } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { action, internalAction, internalQuery, job, mutation, webhook, pachcaEvent, query } = createFunctions<typeof schema, PachcaApi, "notes.add">();

export const api = connection({ host: "api.example.com", secret: "API_KEY", header: "Authorization", prefix: "Bearer " });
export const literal: { readonly host: "api.example.com"; readonly secret: "API_KEY"; readonly kind: "connection" } = api;
// @ts-expect-error у ключа одно место: заголовок или параметр адреса
connection({ host: "maps.example.com", secret: "MAP_KEY", header: "X-Key", query: "key" });

export const report = action({
  docs: "Отчёт из внешнего API",
  callers: { iframe: true },
  fetch: [api, "cdn.example.com"],
  args: {},
  handler: async (ctx) => {
    const r = await ctx.fetch("https://api.example.com/v1/report");
    const total: string | null = r.headers.get("X-Total-Count");
    await ctx.fetch("https://cdn.example.com/a.png");
    // @ts-expect-error тело запроса строка, поток не передать
    await ctx.fetch("https://api.example.com", { method: "POST", body: new ReadableStream() });
    return total;
  },
});

// @ts-expect-error публичная функция без callers
query({ docs: "Список", args: {}, handler: async () => 1 });
// @ts-expect-error без docs
internalAction({ args: {}, handler: async () => 1 });
// @ts-expect-error у фоновой функции нет пользователя
internalAction({ docs: "Фон", pachca: { user: ["chats:read"] }, args: {}, handler: async () => 1 });

export const orders = webhook({
  docs: "Заказы магазина",
  signature: { header: "X-Signature", secret: "ORDERS_SECRET" },
  id: { json: "data.id" },
  body: v.object({ data: v.object({ id: v.string() }) }),
  calls: ["notes.add"],
  handler: async (ctx, req) => {
    const id: string = req.body.data.id;
    // @ts-expect-error у вебхука нет пользователя
    void ctx.actor.id;
    return id;
  },
});

export const onMessage = pachcaEvent("message.new", { docs: "Новое сообщение", pachca: { bot: ["messages:create"] }, handler: async () => {} });
// @ts-expect-error неизвестное событие
pachcaEvent("message.deleted", { docs: "Удаление", handler: async () => {} });

const browser = defineBrowser({ hosts: ["*.tiles.example.com", "cdn.example.com"] });
void browser.fetch("https://a.tiles.example.com/1/2/3.png");
void browser.fetch("https://cdn.example.com");
// @ts-expect-error хоста нет в browser.ts
void browser.fetch("https://evil.example.com/x");

// Аудитории: у открытых функций и событий, хотя бы одна
export const planners = audience({ name: "Планировщики", docs: "Планируют задачи команды" });
export const plan = mutation({ docs: "План", callers: { iframe: true }, audiences: [planners], args: {}, handler: async (ctx) => {
  const mine: readonly string[] = ctx.actor?.audiences ?? [];
  return mine.length;
} });
export const onPlan = pachcaEvent("message.new", { docs: "Сообщение планировщика", audiences: [planners], handler: async () => {} });
// @ts-expect-error пустой список аудиторий
query({ docs: "Пусто", callers: { iframe: true }, audiences: [], args: {}, handler: async () => 1 });
// @ts-expect-error у внутренней функции аудиторий нет
internalQuery({ docs: "Внутри", audiences: [planners], args: {}, handler: async () => 1 });
// @ts-expect-error у вебхука аудиторий нет
webhook({ docs: "Хук", allow: ["10.0.0.1"], audiences: [planners], handler: async () => {} });
// @ts-expect-error аудитория это audience(), не строка
query({ docs: "Строкой", callers: { iframe: true }, audiences: ["planners"], args: {}, handler: async () => 1 });

// returns: обязателен у открытых внешнему API и у обработчиков с any или unknown
export const forApi = query({ docs: "Для API", callers: { api: true }, args: {}, returns: v.number(), handler: async () => 1 });
// @ts-expect-error открыта API без returns
query({ docs: "Для API", callers: { api: true }, args: {}, handler: async () => 1 });
// @ts-expect-error открыта API и экрану без returns
job({ docs: "Задание", callers: { iframe: true, api: true }, args: {}, handler: async () => 1 });
export const screen = query({ docs: "Экран", callers: { iframe: true, api: false }, args: {}, handler: async () => 1 });
declare const anyValue: any;
// @ts-expect-error обработчик возвращает any
internalQuery({ docs: "any", args: {}, handler: async () => anyValue });
// @ts-expect-error обработчик возвращает unknown
internalAction({ docs: "unknown", args: {}, handler: async () => JSON.parse("1") as unknown });
export const typedAny = internalQuery({ docs: "any с returns", args: {}, returns: v.string(), handler: async () => anyValue });
export const nothing = internalAction({ docs: "Ничего", args: {}, handler: async () => {} });
// @ts-expect-error returns задан, а обработчик возвращает другое
query({ docs: "Не то", callers: { api: true }, args: {}, returns: v.number(), handler: async () => "x" });

// doc: документ таблицы с системными полями
export const notes = query({ docs: "Заметки", callers: { api: true }, db: { read: ["notes"] }, args: {}, returns: v.array(doc(schema, "notes")),
  handler: async (ctx) => ctx.db.query("notes").collect() });
const one: Validator<Doc<typeof schema, "notes">, false> = doc(schema, "notes");
const named: Validator<Doc<typeof schema, "notes"> & { author: string }, false> = v.object({ ...doc(schema, "notes").fields, author: v.string() });
void one;
void named;
// @ts-expect-error таблицы нет в схеме
doc(schema, "missing");
// @ts-expect-error добавочные поля не третьим аргументом, а через .fields
doc(schema, "notes", { author: v.string() });
// @ts-expect-error в документе без добавочных полей нет author
const noAuthor: Validator<{ author: string }, false> = doc(schema, "notes");
void noAuthor;

// v.null и v.union: функция, которая может ничего не найти
export const maybeNote = query({ docs: "Заметка или null", callers: { api: true }, db: { read: ["notes"] }, args: { id: v.id("notes") },
  returns: v.union(doc(schema, "notes"), v.null()), handler: async (ctx, { id }) => ctx.db.get("notes", id) });
const either: Validator<string | number, false> = v.union(v.string(), v.number());
void either;
// @ts-expect-error union без null не принимает null
query({ docs: "Не null", callers: { api: true }, db: { read: ["notes"] }, args: { id: v.id("notes") }, returns: doc(schema, "notes"), handler: async (ctx, { id }) => ctx.db.get("notes", id) });
// @ts-expect-error в union хотя бы два варианта
v.union(v.string());
// @ts-expect-error необязательное значение не вариант union
v.union(v.string(), v.optional(v.number()));
