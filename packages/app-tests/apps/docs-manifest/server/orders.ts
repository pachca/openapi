import { AppError, v } from "@pachca/app-sdk/server";
import { action, internalMutation, internalQuery, query } from "../_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    return ctx.db.query("orders").order("desc").take(100);
  },
});

export const byNumber = internalQuery({
  args: { number: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("orders")
      .withIndex("by_number", (q) => q.eq("number", args.number))
      .first(),
});

export const setStatus = internalMutation({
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

// Ключ DELIVERY_KEY платформа добавит в запрос сама
export const track = action({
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

// Ключ GEO_KEY уходит параметром key
export const locate = action({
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

// Список сотрудников от имени того, кто открыл приложение
export const couriers = action({
  args: {},
  returns: v.array(v.object({ id: v.number(), name: v.string() })),
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const { data } = await ctx.pachca.user.users.listUsers({ query: { limit: 50 } });
    return data.map((user) => ({ id: user.id, name: `${user.firstName} ${user.lastName}` }));
  },
});
