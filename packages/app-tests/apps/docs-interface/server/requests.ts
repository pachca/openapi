import { AppError, doc, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Заявки сотрудника, новые сверху, до 100",
  callers: { ui: true, api: true },
  db: { read: ["requests"] },
  args: {},
  returns: v.array(doc(schema, "requests")),
  handler: async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    return ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", actor.id))
      .order("desc")
      .take(100);
  },
});

export const get = query({
  docs: "Одна заявка сотрудника, чужая не видна",
  callers: { ui: true, api: true },
  db: { read: ["requests"] },
  args: { id: v.id("requests") },
  returns: v.union(doc(schema, "requests"), v.null()),
  handler: async (ctx, { id }) => {
    const request = await ctx.db.get("requests", id);
    return request && request.owner === ctx.actor?.id ? request : null;
  },
});

export const add = mutation({
  docs: "Добавляет заявку на закупку, до 200 символов",
  callers: { ui: true, api: true },
  db: { write: ["requests"] },
  args: { title: v.string() },
  returns: v.id("requests"),
  handler: async (ctx, { title }) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!title.trim()) throw new AppError("Напишите, что купить", { code: "empty_title" });
    if (title.length > 200) throw new AppError("Не больше 200 символов", { code: "title_too_long" });
    return ctx.db.insert("requests", { title: title.trim(), done: false, owner: ctx.actor.id });
  },
});

export const setDone = mutation({
  docs: "Отмечает свою заявку выполненной или снимает отметку",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), done: v.boolean() },
  handler: async (ctx, { id, done }) => {
    const request = await ctx.db.get("requests", id);
    if (!request || request.owner !== ctx.actor?.id) {
      throw new AppError("Заявки нет", { code: "request_not_found", status: 404 });
    }
    await ctx.db.patch("requests", id, { done });
  },
});

export const order = mutation({
  docs: "Ставит отправку заказа поставщику по своей заявке",
  callers: { ui: true },
  db: { write: ["requests"] },
  schedules: { bot: [internal.catalog.order] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const request = await ctx.db.get("requests", id);
    if (!request || request.owner !== ctx.actor?.id) {
      throw new AppError("Заявки нет", { code: "request_not_found", status: 404 });
    }
    if (request.order) throw new AppError("Заказ уже отправлен", { code: "already_ordered", status: 409 });
    const order = await ctx.schedules.create({
      name: "Отправить заказ поставщику",
      as: "bot",
      handler: internal.catalog.order,
      args: { title: request.title },
      delay: 0,
    });
    await ctx.db.patch("requests", id, { order });
  },
});

export const run = query({
  docs: "Номер запуска, который отправляет заказ по заявке сотрудника",
  callers: { ui: true },
  db: { read: ["_scheduled", "requests"] },
  args: { schedule: v.string(), id: v.id("requests") },
  handler: async (ctx, args) => {
    const row = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", args.schedule)).first();
    if (row?.fn !== "catalog.order") return null;
    const request = await ctx.db.get("requests", args.id);
    if (!request || request.owner !== ctx.actor?.id || request.order !== args.schedule) return null;
    return row._id;
  },
});
