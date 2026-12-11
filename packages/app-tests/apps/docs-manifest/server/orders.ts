import { AppError, audience, connection, connector, doc, v } from "@pachca/app-sdk/server";
import { action, internalMutation, internalQuery, mutation, query } from "../_generated/server";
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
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
    await ctx.db.delete("orders", args.id);
  },
});

export const byNumber = internalQuery({
  docs: "Заказ по номеру",
  db: { read: ["orders"] },
  args: { number: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("orders")
      .withIndex("by_number", (q) => q.eq("number", args.number))
      .first(),
});

export const setStatus = internalMutation({
  docs: "Меняет статус заказа или заводит новый",
  db: { write: ["orders"] },
  args: { number: v.string(), status: v.string() },
  handler: async (ctx, args) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_number", (q) => q.eq("number", args.number))
      .first();
    if (order) await ctx.db.patch("orders", order._id, { status: args.status });
    else await ctx.db.insert("orders", args);
  },
});

export const track = action({
  docs: "Статус заказа в службе доставки",
  callers: { ui: true },
  fetch: [delivery],
  args: { number: v.string() },
  returns: v.object({ status: v.string() }),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    // Номер встаёт в путь: «..» увёл бы запрос на другой адрес сервиса
    if (!/^[\w-]+$/.test(args.number)) throw new AppError("Такого заказа нет", { code: "bad_number", status: 422 });
    const res = await ctx.fetch(`https://api.example.com/orders/${args.number}`);
    if (!res.ok) throw new AppError("Служба доставки не ответила", { code: "delivery_failed" });
    const order = (await res.json()) as { status: string };
    return { status: order.status };
  },
});

export const locate = action({
  docs: "Координаты адреса из геосервиса",
  callers: { ui: true },
  fetch: [geo],
  args: { address: v.string() },
  returns: v.object({ lat: v.number(), lon: v.number() }),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const res = await ctx.fetch(`https://geo.example.com:8443/search?text=${encodeURIComponent(args.address)}`);
    if (!res.ok) throw new AppError("Адрес не нашёлся", { code: "address_not_found", status: 404 });
    const point = (await res.json()) as { lat: number; lon: number };
    return { lat: point.lat, lon: point.lon };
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!/^[\w-]+$/.test(args.number)) throw new AppError("Такого заказа нет", { code: "bad_number", status: 422 });
    const res = await ctx.fetch(`https://api.tracker.example.com/issues?order=${args.number}`);
    if (!res.ok) throw new AppError("Трекер не ответил", { code: "tracker_failed" });
    return (await res.json()) as { id: string; title: string }[];
  },
});

export const couriers = action({
  docs: "Сотрудники пространства от имени того, кто открыл приложение",
  callers: { ui: true },
  pachca: { user: ["users:read"] },
  args: {},
  returns: v.array(v.object({ id: v.number(), name: v.string() })),
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const { data } = await ctx.pachca.user.users.listUsers({ query: { limit: 50 } });
    return data.map((user) => ({ id: user.id, name: `${user.firstName} ${user.lastName}` }));
  },
});
