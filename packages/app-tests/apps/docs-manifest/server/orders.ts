import { err, ok, audience, connection, connector, doc, v } from "@pachca/app-sdk/server";
import { action, mutation, query } from "../_generated/server";
import schema from "../schema";

// Ключ DELIVERY_KEY платформа добавит в заголовок Authorization
export const delivery = connection({
  host: "api.example.com",
  secret: "DELIVERY_KEY",
  header: "Authorization",
  prefix: "Bearer ",
});

// Ключ GEO_KEY уходит параметром key
export const geo = connection({ host: "geo.example.com:8443", secret: "GEO_KEY", query: "key" });

// Сотрудник входит в трекер сам, токен платформа добавит в запросы от его имени. Хосты тоже перечисляют точно
export const tracker = connector({ name: "tracker", hosts: ["tracker.example.com", "api.tracker.example.com"], scopes: ["issues:read"] });

// Аудитория: кому из сотрудников открыты функции с ней. Состав задают методом PUT /apps/{id}/audiences/{name}
export const managers = audience({ name: "Менеджеры заказов", docs: "Менеджеры, которые ведут заказы" });

export const list = query({
  docs: "Последние сто заказов",
  callers: { ui: true, api: true },
  db: { read: ["orders"] },
  args: {},
  returns: v.array(doc(schema, "orders")),
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    return ctx.db.query("orders").order("desc").take(100);
  },
});

export const remove = mutation({
  docs: "Удаляет заказ",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["orders"] },
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const deleteResult = await ctx.db.delete("orders", args.id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

export const byNumber = query({
  docs: "Заказ по номеру",
  db: { read: ["orders"] },
  args: { number: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("orders")
      .withIndex("by_number", (q) => q.eq("number", args.number))
      .first(),
});

export const setStatus = mutation({
  docs: "Меняет статус заказа или заводит новый",
  db: { write: ["orders"] },
  args: { number: v.string(), status: v.string() },
  handler: async (ctx, args) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_number", (q) => q.eq("number", args.number))
      .first().unwrapOr(null);
    if (order) {
      const patchResult = await ctx.db.patch("orders", order._id, { status: args.status });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("orders", args);
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});

export const track = action({
  docs: "Статус заказа в службе доставки",
  callers: { ui: true },
  fetch: [delivery],
  args: { number: v.string() },
  returns: v.object({ status: v.string() }),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    // Номер встаёт в путь: «..» увёл бы запрос на другой адрес сервиса
    if (!/^[\w-]+$/.test(args.number)) return err({ code: "bad_number", status: 422, message: "Такого заказа нет" });
    const resResult = await ctx.fetch(`https://api.example.com/orders/${args.number}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "delivery_failed", message: "Служба доставки не ответила" });
    const order = (await res.json()) as { status: string };
    return ok({ status: order.status });
  },
});

export const locate = action({
  docs: "Координаты адреса из геосервиса",
  callers: { ui: true },
  fetch: [geo],
  args: { address: v.string() },
  returns: v.object({ lat: v.number(), lon: v.number() }),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const resResult = await ctx.fetch(`https://geo.example.com:8443/search?text=${encodeURIComponent(args.address)}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "address_not_found", status: 404, message: "Адрес не нашёлся" });
    const point = (await res.json()) as { lat: number; lon: number };
    return ok({ lat: point.lat, lon: point.lon });
  },
});

export const tickets = action({
  docs: "Заявки по заказу в трекере от имени сотрудника",
  callers: { ui: true },
  audiences: [managers],
  fetch: [tracker],
  args: { number: v.string() },
  returns: v.array(v.object({ id: v.string(), title: v.string() })),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (!/^[\w-]+$/.test(args.number)) return err({ code: "bad_number", status: 422, message: "Такого заказа нет" });
    const resResult = await ctx.fetch(`https://api.tracker.example.com/issues?order=${args.number}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "tracker_failed", message: "Трекер не ответил" });
    return ok((await res.json()) as { id: string; title: string }[]);
  },
});

export const couriers = action({
  docs: "Сотрудники пространства от имени того, кто открыл приложение",
  callers: { ui: true },
  pachca: { user: ["users:read"] },
  args: {},
  returns: v.array(v.object({ id: v.number(), name: v.string() })),
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const listUsersResult = await ctx.pachca.user.users.listUsers({ query: { limit: 50 } });
    if (listUsersResult.isErr()) return err(listUsersResult.error);
    const { data } = listUsersResult.value;
    return ok(data.map((user) => ({ id: user.id, name: `${user.firstName} ${user.lastName}` })));
  },
});
