// Типы объявлений, которых нет в каталоге прав (contract/rights.json): литералы подключений, ответ ctx.fetch, вебхуки и
// события, хосты браузера. Проверяет tsc --noEmit.
import { defineBrowser } from "../../src/browser.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { connection, createFunctions, defineSchema, defineTable, v } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { action, internalAction, webhook, pachcaEvent, query } = createFunctions<typeof schema, PachcaApi, "notes.add">();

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
