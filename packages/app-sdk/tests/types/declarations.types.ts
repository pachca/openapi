// Типы объявлений, которых нет в каталоге прав (contract/rights.json): литералы подключений и коннекторов, ответ ctx.fetch,
// вебхуки и события, хосты браузера. Проверяет tsc --noEmit.
import { defineBrowser } from "../../src/browser.ts";
import { defineDevice } from "../../src/device.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { audience, bot, connection, connector, createFunctions, defineSchema, defineTable, doc, v, type ApiFromModules, type Doc, type FunctionRef, type Id, type Validator, type WidgetResult } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { action, internalAction, internalQuery, job, mutation, webhook, pachcaEvent, query, widget } = createFunctions<typeof schema, PachcaApi, "notes.add">();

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
    const r = await ctx.fetch("https://api.example.com/v1/report");
    const total: string | null = r.headers.get("X-Total-Count");
    await ctx.fetch("https://cdn.example.com/a.png");
    // @ts-expect-error тело запроса строка, поток не передать
    await ctx.fetch("https://api.example.com", { method: "POST", body: new ReadableStream() });
    return total;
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
    const r = await ctx.fetch("https://sentry.example.com/api/0/projects/");
    await ctx.fetch("https://api.sentry.example.com");
    await ctx.fetch("https://api.example.com/v1/report");
    // @ts-expect-error хоста нет ни в коннекторе, ни в подключении
    await ctx.fetch("https://other.example.com/x");
    return r.status;
  },
});
// @ts-expect-error у запроса сети нет, коннектор её не даёт
query({ docs: "Сеть", callers: { ui: true }, fetch: [sentry], args: {}, handler: async () => 1 });
// В фоне сотрудника нет: коннектор не берёт ни один фоновый вид, а подключение и хост берут
// @ts-expect-error у internalAction нет сотрудника
internalAction({ docs: "Фон", fetch: [sentry], args: {}, handler: async () => 1 });
// @ts-expect-error у задания нет сотрудника
job({ docs: "Задание", callers: { ui: true }, fetch: [api, sentry], args: {}, handler: async () => 1 });
// @ts-expect-error у вебхука нет сотрудника
webhook({ docs: "Вебхук", allow: ["10.0.0.0/8"], fetch: [sentry], handler: async () => 1 });
// @ts-expect-error у события нет сотрудника
pachcaEvent("message.new", { docs: "Событие", fetch: [sentry], handler: async () => 1 });
export const backgroundFetch = internalAction({
  docs: "Фон ходит с ключом и без",
  fetch: [api, "cdn.example.com"],
  args: {},
  handler: async (ctx) => (await ctx.fetch("https://api.example.com/v1")).ok && (await ctx.fetch("https://cdn.example.com/a")).ok,
});
// @ts-expect-error коннектор это не хост-строка и не подключение: только значение connector()
action({ docs: "Не то", callers: { ui: true }, fetch: [{ kind: "connector" }], args: {}, handler: async () => 1 });

// @ts-expect-error публичная функция без callers
query({ docs: "Список", args: {}, handler: async () => 1 });
// @ts-expect-error без docs
internalAction({ args: {}, handler: async () => 1 });
// @ts-expect-error у фоновой функции нет пользователя
internalAction({ docs: "Фон", pachca: { user: ["chats:read"] }, args: {}, handler: async () => 1 });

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
    return id;
  },
});

export const gitlab = webhook({ docs: "GitLab", signature: { from: "gitlab", secret: "GITLAB_HOOK" }, handler: async () => {} });
// @ts-expect-error прежняя запись подписи, без from
webhook({ docs: "Заказы", signature: { header: "X-Signature", secret: "S" }, handler: async () => {} });
// @ts-expect-error схему известного сервиса не меняют
webhook({ docs: "GitLab", signature: { from: "gitlab", secret: "S", header: "X-Signature" }, handler: async () => {} });
// @ts-expect-error своей схеме нужен вид значения заголовка
webhook({ docs: "Заказы", signature: { from: "custom", secret: "S", header: "X-Signature" }, handler: async () => {} });

export const onMessage = pachcaEvent("message.new", { docs: "Новое сообщение", pachca: { bot: ["messages:create"] }, handler: async () => {} });
// @ts-expect-error неизвестное событие
pachcaEvent("message.deleted", { docs: "Удаление", handler: async () => {} });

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
  return mine.length;
} });
export const onPlan = pachcaEvent("message.new", { docs: "Сообщение планировщика", audiences: [planners], handler: async () => {} });
// @ts-expect-error пустой список аудиторий
query({ docs: "Пусто", callers: { ui: true }, audiences: [], args: {}, handler: async () => 1 });
// @ts-expect-error у внутренней функции аудиторий нет
internalQuery({ docs: "Внутри", audiences: [planners], args: {}, handler: async () => 1 });
// @ts-expect-error у вебхука аудиторий нет
webhook({ docs: "Хук", allow: ["10.0.0.1"], audiences: [planners], handler: async () => {} });
// @ts-expect-error аудитория это audience(), не строка
query({ docs: "Строкой", callers: { ui: true }, audiences: ["planners"], args: {}, handler: async () => 1 });

// returns: обязателен у открытых внешнему API и у обработчиков с any или unknown
export const forApi = query({ docs: "Для API", callers: { api: true }, args: {}, returns: v.number(), handler: async () => 1 });
// @ts-expect-error открыта API без returns
query({ docs: "Для API", callers: { api: true }, args: {}, handler: async () => 1 });
// @ts-expect-error открыта API и экрану без returns
job({ docs: "Задание", callers: { ui: true, api: true }, args: {}, handler: async () => 1 });
export const screen = query({ docs: "Экран", callers: { ui: true, api: false }, args: {}, handler: async () => 1 });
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

// widget: свой ctx как у action, callers и returns нет, ответ это блоки
declare const addRef: FunctionRef<"mutation", { id: Id<"notes"> }, null>;
declare const insideRef: FunctionRef<"query", {}, null>;
export const card = widget({ docs: "Опрос", audiences: [planners], calls: ["notes.add"], args: { id: v.id("notes") },
  handler: async (ctx, { id }) => ({ path: `/notes/${id}`, blocks: [
    { type: "person", userId: ctx.actor.id },
    { type: "button", text: "Добавить", action: { fn: addRef, args: { id } } },
  ] }) });
declare const cards: ApiFromModules<{ polls: { card: typeof card } }>;
export const cardRef: FunctionRef<"widget", { id: Id<"notes"> }, WidgetResult> = cards.polls.card;
// @ts-expect-error у виджета нет ctx.db
widget({ docs: "База", args: {}, handler: async (ctx) => ({ blocks: [{ type: "text", text: String(ctx.db) }] }) });
// @ts-expect-error кнопка не вызывает внутреннюю функцию
widget({ docs: "Внутренняя", args: {}, handler: async () => ({ blocks: [{ type: "button", text: "Да", action: { fn: insideRef } }] }) });

// Подключённые боты: у действий и фоновых функций, скоупы функции в pachca.as
export const reporter = bot({ name: "reporter", scopes: ["messages:create", "chats:read"] });
export const duty = bot({ name: "duty", scopes: ["chats:read"] });
const greeting = { body: { message: { entityId: 1, content: "Сводка" } } };
export const digest = action({
  docs: "Сводка", callers: { ui: true }, pachca: { bot: ["chats:read"], as: { reporter: ["messages:create"] } }, args: {},
  handler: async (ctx) => {
    await ctx.pachca.as(reporter).messages.createMessage(greeting);
    // @ts-expect-error скоупа chats:read у бота в этой функции нет, хотя он есть в bot() и у бота приложения
    await ctx.pachca.as(reporter).chats.listChats({});
    // @ts-expect-error скоуп подключённого бота не даёт права боту приложения
    await ctx.pachca.bot.messages.createMessage(greeting);
    // @ts-expect-error без uploads:write и files файл не загрузить
    await ctx.pachca.as(reporter).uploadFile("x");
    // @ts-expect-error бота нет в pachca.as
    ctx.pachca.as(duty);
    // @ts-expect-error только значение bot(), не имя
    ctx.pachca.as("reporter");
  },
});
job({ docs: "Отправка", callers: { ui: true }, pachca: { as: { reporter: ["messages:create"] } }, args: {}, handler: async (ctx) => void (await ctx.pachca.as(reporter).messages.createMessage(greeting)) });
internalAction({ docs: "Фон", pachca: { as: { reporter: ["messages:create"] } }, args: {}, handler: async (ctx) => void (await ctx.pachca.as(reporter).messages.createMessage(greeting)) });
webhook({ docs: "Хук", allow: ["10.0.0.1"], pachca: { as: { reporter: ["messages:create"] } }, handler: async (ctx) => void (await ctx.pachca.as(reporter).messages.createMessage(greeting)) });
pachcaEvent("message.new", { docs: "Событие", pachca: { as: { reporter: ["messages:create"] } }, handler: async (ctx) => void (await ctx.pachca.as(reporter).messages.createMessage(greeting)) });
widget({ docs: "Карточка", pachca: { as: { duty: ["chats:read"] } }, args: {}, handler: async (ctx) => ({ blocks: [{ type: "text" as const, text: String((await ctx.pachca.as(duty).chats.listChats({})).data.length) }] }) });
action({ docs: "Без as", callers: { ui: true }, pachca: { bot: ["chats:read"] }, args: {}, handler: async (ctx) => {
  // @ts-expect-error без pachca.as нет ctx.pachca.as
  ctx.pachca.as(reporter);
} });
query({ docs: "Без pachca", callers: { ui: true }, args: {}, handler: async (ctx) => {
  // @ts-expect-error у запроса нет ctx.pachca
  void ctx.pachca;
} });
mutation({ docs: "Без pachca", callers: { ui: true }, args: {}, handler: async (ctx) => {
  // @ts-expect-error у мутации нет ctx.pachca
  void ctx.pachca;
} });
action({ docs: "Без pachca", callers: { ui: true }, args: {}, handler: async (ctx) => {
  // @ts-expect-error действие не объявило pachca
  void ctx.pachca;
} });
// @ts-expect-error неизвестный скоуп
action({ docs: "Опечатка", callers: { ui: true }, pachca: { as: { reporter: ["messages:send"] } }, args: {}, handler: async () => 1 });
// @ts-expect-error у запроса нет pachca
query({ docs: "Запрос", callers: { ui: true }, pachca: { as: { reporter: ["chats:read"] } }, args: {}, handler: async () => 1 });
// @ts-expect-error у мутации нет pachca
mutation({ docs: "Мутация", callers: { ui: true }, pachca: { as: { reporter: ["chats:read"] } }, args: {}, handler: async () => 1 });
// @ts-expect-error боту нужен хотя бы один скоуп
bot({ name: "empty", scopes: [] });
