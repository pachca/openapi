import { ok as success } from "../../src/server.ts";
// Типы объявлений, которых нет в каталоге прав (contract/rights.json): литералы подключений и коннекторов, ответ ctx.fetch,
// вебхуки и события, хосты браузера. Проверяет tsc --noEmit.
import { defineBrowser } from "../../src/browser.ts";
import { defineDevice } from "../../src/device.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { audience, connection, connector, createFunctions, defineSchema, defineTable, doc, v, type ApiFromModules, type Doc, type FunctionRef, type Id, type Validator, type WidgetResult } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { action, job, query, mutation, webhook, pachcaEvent, widget } = createFunctions<typeof schema, PachcaApi, "notes.add">();

export const api = connection({ host: "api.example.com", secret: "API_KEY", header: "Authorization", prefix: "Bearer " });
export const literal: { readonly host: "api.example.com"; readonly secret: "API_KEY"; readonly kind: "connection" } = api;
// @ts-expect-error у ключа одно место: заголовок или параметр адреса
connection({ host: "maps.example.com", secret: "MAP_KEY", header: "X-Key", query: "key" });

export const report = action({
  docs: "Отчёт из внешнего API",
  callers: { ui: true },
  fetch: [api, "cdn.example.com"],
  args: {},
  handler: async (ctx) => {
    const r = (await ctx.fetch("https://api.example.com/v1/report"))._unsafeUnwrap();
    const total: string | null = r.headers.get("X-Total-Count");
    await ctx.fetch("https://cdn.example.com/a.png");
    const form = new FormData();
    form.set("file", new Blob([await r.arrayBuffer()]), "отчёт.pdf");
    for (const body of ["текст", new Uint8Array(2), new ArrayBuffer(2), await r.blob(), form, new URLSearchParams({ q: "1" })])
      await ctx.fetch("https://api.example.com", { method: "POST", headers: new Headers({ "x-id": "1" }), body });
    // @ts-expect-error поток телом запроса не передать
    await ctx.fetch("https://api.example.com", { method: "POST", body: new ReadableStream() });
    return success(total);
  },
});

// Коннектор: хосты сервиса, вход сотрудника. `fetch: [sentry]` открывает все его хосты
export const sentry = connector({ name: "sentry", hosts: ["sentry.example.com", "api.sentry.example.com"], scopes: ["org:read", "project:read"] });
export const literalConnector: { readonly kind: "connector"; readonly name: "sentry"; readonly hosts: readonly ["sentry.example.com", "api.sentry.example.com"] } = sentry;
// @ts-expect-error хотя бы один хост
connector({ name: "empty", hosts: [] });
// @ts-expect-error нужно имя
connector({ hosts: ["a.example.com"] });
// @ts-expect-error права строками
connector({ name: "bad", hosts: ["a.example.com"], scopes: [1] });

export const projects = action({
  docs: "Проекты сотрудника в Sentry",
  callers: { ui: true },
  fetch: [sentry, api],
  args: {},
  handler: async (ctx) => {
    const r = (await ctx.fetch("https://sentry.example.com/api/0/projects/"))._unsafeUnwrap();
    await ctx.fetch("https://api.sentry.example.com");
    await ctx.fetch("https://api.example.com/v1/report");
    // @ts-expect-error хоста нет ни в коннекторе, ни в подключении
    await ctx.fetch("https://other.example.com/x");
    return success(r.status);
  },
});
// @ts-expect-error у запроса сети нет, коннектор её не даёт
query({ docs: "Сеть", callers: { ui: true }, fetch: [sentry], args: {}, handler: async () => success(1) });
// Вебхук и фоновое событие работают без сотрудника: коннектора у них нет, а у задания и нажатия кнопки есть
job({ docs: "Фон", type: "action", fetch: [sentry], args: {}, handler: async () => success(1) });
job({ docs: "Задание", type: "action", callers: { ui: true }, fetch: [api, sentry], args: {}, handler: async () => success(1) });
// @ts-expect-error у вебхука нет сотрудника
webhook({ docs: "Вебхук", allow: ["10.0.0.0/8"], fetch: [sentry], handler: async () => success(1) });
pachcaEvent({ docs: "Кнопка", match: { event: "button.click" }, fetch: [sentry], handler: async (ctx) => success(((await ctx.fetch("https://sentry.example.com/api"))._unsafeUnwrap()).status) });
// @ts-expect-error у фонового события нет сотрудника
pachcaEvent({ docs: "Событие", match: { event: "message.new", addressing: "none" }, fetch: [sentry], handler: async () => success(1) });
export const backgroundFetch = job({
  docs: "Фон ходит с ключом и без",
  type: "action",
  fetch: [api, "cdn.example.com"],
  args: {},
  handler: async (ctx) => success(((await ctx.fetch("https://api.example.com/v1"))._unsafeUnwrap()).ok && ((await ctx.fetch("https://cdn.example.com/a"))._unsafeUnwrap()).ok),
});
// @ts-expect-error коннектор это не хост-строка и не подключение: только значение connector()
action({ docs: "Не то", callers: { ui: true }, fetch: [{ kind: "connector" }], args: {}, handler: async () => success(1) });

// @ts-expect-error action всегда нужен callers
action({ docs: "Список", args: {}, handler: async () => success(1) });
// @ts-expect-error без docs
job({ type: "action", args: {}, handler: async () => success(1) });
job({ docs: "Фон", type: "action", pachca: { user: ["chats:read"] }, args: {}, handler: async () => success(1) });

export const orders = webhook({
  docs: "Заказы магазина",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { json: "data.id" },
  body: v.object({ data: v.object({ id: v.string() }) }),
  calls: ["notes.add"],
  handler: async (ctx, req) => {
    const id: string = req.body.data.id;
    // @ts-expect-error у вебхука нет пользователя
    void ctx.actor.id;
    return success(id);
  },
});

export const gitlab = webhook({ docs: "GitLab", signature: { from: "gitlab", secret: "GITLAB_HOOK" }, handler: async () => { return success(); } });
// @ts-expect-error прежняя запись подписи, без from
webhook({ docs: "Заказы", signature: { header: "X-Signature", secret: "S" }, handler: async () => { return success(); } });
// @ts-expect-error схему известного сервиса не меняют
webhook({ docs: "GitLab", signature: { from: "gitlab", secret: "S", header: "X-Signature" }, handler: async () => { return success(); } });
// @ts-expect-error своей схеме нужен вид значения заголовка
webhook({ docs: "Заказы", signature: { from: "custom", secret: "S", header: "X-Signature" }, handler: async () => { return success(); } });

// События: условие в match, права сотрудника только у прямого обращения
export const onMessage = pachcaEvent({ docs: "Все сообщения", match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] }, pachca: { bot: ["messages:create"] }, handler: async (ctx, event) => {
  const nobody: null = ctx.actor;
  return success([nobody, event.content]);
} });
export const onAnswer = pachcaEvent({ docs: "Обращение к боту", match: { event: "message.new", addressing: ["direct", "mention", "reply"] }, pachca: { user: ["chats:read"] }, handler: async (ctx, event) => {
  await ctx.pachca.user.chats.listChats({});
  // Обращение через программу, которой сотрудник дал доступ, видно по источнику
  return success(event.source === "application" ? event.application?.name : ctx.actor?.id);
} });
export const onJoin = pachcaEvent({ docs: "Запись на смену", match: { event: "button.click", data: "join" }, handler: async (ctx, event) => success([ctx.actor?.id, event.trigger_id, event.user_id]) });
export const onForm = pachcaEvent({ docs: "Заявка", match: { event: "view.submit", callback_id: "request" }, pachca: { user: ["messages:create"] }, handler: async (_, event) => success(event.data) });
export const onCall = pachcaEvent({ docs: "Начало звонка", match: { event: "video_call.started" }, pachca: { bot: ["video_calls:record"] }, handler: async (ctx, event) => {
  const nobody: null = ctx.actor;
  await ctx.pachca.bot.chats.startVideoCallRecording({ path: { videoRoomId: event.video_room_id } });
  return success([nobody, event.owner_id]);
} });
// @ts-expect-error начало звонка приходит без сотрудника
pachcaEvent({ docs: "Начало звонка", match: { event: "video_call.started" }, pachca: { user: ["chats:read"] }, handler: async () => { return success(); } });
// @ts-expect-error addressing бывает только у сообщений
pachcaEvent({ docs: "Начало звонка", match: { event: "video_call.started", addressing: ["direct"] }, handler: async () => { return success(); } });
// @ts-expect-error события других сообщений приходят без сотрудника
pachcaEvent({ docs: "Все сообщения", match: { event: "message.new", addressing: ["direct", "none"] }, pachca: { user: ["chats:read"] }, handler: async () => { return success(); } });
// @ts-expect-error неизвестное событие
pachcaEvent({ docs: "Удаление", match: { event: "message.deleted" }, handler: async () => { return success(); } });
// @ts-expect-error data уточняет нажатие кнопки
pachcaEvent({ docs: "Сообщение", match: { event: "message.new", addressing: "none", data: "join" }, handler: async () => { return success(); } });
// @ts-expect-error callback_id уточняет форму
pachcaEvent({ docs: "Кнопка", match: { event: "button.click", callback_id: "request" }, handler: async () => { return success(); } });
// @ts-expect-error у сообщений addressing обязателен
pachcaEvent({ docs: "Сообщение", match: { event: "message.new" }, handler: async () => { return success(); } });
// @ts-expect-error список обращений не пуст
pachcaEvent({ docs: "Сообщение", match: { event: "message.new", addressing: [] }, handler: async () => { return success(); } });
// @ts-expect-error неизвестное обращение
pachcaEvent({ docs: "Сообщение", match: { event: "message.new", addressing: "thread" }, handler: async () => { return success(); } });
// @ts-expect-error нужен match
pachcaEvent({ docs: "Сообщение", handler: async () => { return success(); } });
// @ts-expect-error тип события пишут в match, а не первым аргументом
pachcaEvent("message.new", { docs: "Сообщение", handler: async () => { return success(); } });
// @ts-expect-error у события нет callers
pachcaEvent({ docs: "Сообщение", match: { event: "message.new", addressing: "none" }, callers: { ui: true }, handler: async () => { return success(); } });

const browser = defineBrowser({ hosts: ["*.tiles.example.com", "cdn.example.com"] });
void browser.fetch("https://a.tiles.example.com/1/2/3.png");
void browser.fetch("https://cdn.example.com");
// @ts-expect-error хоста нет в browser.ts
void browser.fetch("https://evil.example.com/x");

const media = defineDevice({ camera: true, geolocation: true, microphone: true });
void media.names;

// Аудитории: у открытых функций и событий, хотя бы одна
export const planners = audience({ name: "Планировщики", docs: "Планируют задачи команды" });
export const plan = mutation({ docs: "План", callers: { ui: true }, audiences: [planners], args: {}, handler: async (ctx) => {
  const mine: readonly string[] = ctx.actor?.audiences ?? [];
  return success(mine.length);
} });
export const onPlan = pachcaEvent({ docs: "Сообщение планировщика", match: { event: "message.new", addressing: "none" }, audiences: [planners], handler: async () => { return success(); } });
// @ts-expect-error пустой список аудиторий
query({ docs: "Пусто", callers: { ui: true }, audiences: [], args: {}, handler: async () => success(1) });
// @ts-expect-error у внутренней функции аудиторий нет
query({ docs: "Внутри", audiences: [planners], args: {}, handler: async () => success(1) });
// @ts-expect-error у вебхука аудиторий нет
webhook({ docs: "Хук", allow: ["10.0.0.1"], audiences: [planners], handler: async () => { return success(); } });
// @ts-expect-error аудитория это audience(), не строка
query({ docs: "Строкой", callers: { ui: true }, audiences: ["planners"], args: {}, handler: async () => success(1) });

// returns: обязателен у открытых внешнему API и у обработчиков с any или unknown
export const forApi = query({ docs: "Для API", callers: { api: true }, args: {}, returns: v.number(), handler: async () => success(1) });
// @ts-expect-error открыта API без returns
query({ docs: "Для API", callers: { api: true }, args: {}, handler: async () => success(1) });
// @ts-expect-error открыта API и экрану без returns
job({ docs: "Задание", type: "action", callers: { ui: true, api: true }, args: {}, handler: async () => success(1) });
export const screen = query({ docs: "Экран", callers: { ui: true, api: false }, args: {}, handler: async () => success(1) });
declare const anyValue: any;
// @ts-expect-error обработчик возвращает any
query({ docs: "any", args: {}, handler: async () => success(anyValue) });
// @ts-expect-error обработчик возвращает unknown
job({ docs: "unknown", type: "action", args: {}, handler: async () => success(JSON.parse("1") as unknown) });
export const typedAny = query({ docs: "any с returns", args: {}, returns: v.string(), handler: async () => success(anyValue) });
export const nothing = job({ docs: "Ничего", type: "mutation", args: {}, handler: async () => { return success(); } });
// @ts-expect-error returns задан, а обработчик возвращает другое
query({ docs: "Не то", callers: { api: true }, args: {}, returns: v.number(), handler: async () => success("x") });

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

// widget: свой ctx как у action, callers и returns нет, ответ это блоки
declare const addRef: FunctionRef<"mutation", { id: Id<"notes"> }, null>;
declare const insideRef: FunctionRef<"query", {}, null>;
export const card = widget({ docs: "Опрос", audiences: [planners], calls: ["notes.add"], args: { id: v.id("notes") },
  handler: async (ctx, { id }) => success(({ path: `/notes/${id}`, blocks: [
    { type: "person", userId: ctx.actor.id },
    { type: "button", text: "Добавить", action: { fn: addRef, args: { id } } },
  ] })) });
declare const cards: ApiFromModules<{ polls: { card: typeof card } }>;
export const cardRef: FunctionRef<"widget", { id: Id<"notes"> }, WidgetResult> = cards.polls.card;
// @ts-expect-error у виджета нет ctx.db
widget({ docs: "База", args: {}, handler: async (ctx) => success(({ blocks: [{ type: "text", text: String(ctx.db) }] })) });
// @ts-expect-error кнопка не вызывает внутреннюю функцию
widget({ docs: "Внутренняя", args: {}, handler: async () => success(({ blocks: [{ type: "button", text: "Да", action: { fn: insideRef } }] })) });
