import { err, ok, type Result, type AppFailure, doc, v } from "@pachca/app-sdk/server";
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
    if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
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
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    return ok(request && request.owner === ctx.actor?.id ? request : null);
  },
});

export const add = mutation({
  docs: "Добавляет заявку на закупку, до 200 символов",
  callers: { ui: true, api: true },
  db: { write: ["requests"] },
  args: { title: v.string() },
  returns: v.id("requests"),
  handler: async (ctx, { title }) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (!title.trim()) return err({ code: "empty_title", message: "Напишите, что купить" });
    if (title.length > 200) return err({ code: "title_too_long", message: "Не больше 200 символов" });
    return ctx.db.insert("requests", { title: title.trim(), done: false, owner: ctx.actor.id });
  },
});

export const setDone = mutation({
  docs: "Отмечает свою заявку выполненной или снимает отметку",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), done: v.boolean() },
  handler: async (ctx, { id, done }) => {
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request || request.owner !== ctx.actor?.id) {
      return err({ code: "request_not_found", status: 404, message: "Заявки нет" });
    }
    const patchResult = await ctx.db.patch("requests", id, { done });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const order = mutation({
  docs: "Ставит отправку заказа поставщику по своей заявке",
  callers: { ui: true },
  db: { write: ["requests"] },
  schedules: { bot: [internal.catalog.order] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request || request.owner !== ctx.actor?.id) {
      return err({ code: "request_not_found", status: 404, message: "Заявки нет" });
    }
    if (request.order) return err({ code: "already_ordered", status: 409, message: "Заказ уже отправлен" });
    const orderResult = await ctx.schedules.create({
      name: "Отправить заказ поставщику",
      as: "bot",
      handler: internal.catalog.order,
      args: { title: request.title },
      delay: 0,
    });
    if (orderResult.isErr()) return err(orderResult.error);
    const order = orderResult.value;
    const patchResult = await ctx.db.patch("requests", id, { order });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const run = query({
  docs: "Номер запуска, который отправляет заказ по заявке сотрудника",
  callers: { ui: true },
  db: { read: ["_scheduled", "requests"] },
  args: { schedule: v.string(), id: v.id("requests") },
  handler: async (ctx, args) => {
    const row = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", args.schedule)).first().unwrapOr(null);
    if (row?.fn !== "catalog.order") return ok(null);
    const request = await ctx.db.get("requests", args.id).unwrapOr(null);
    if (!request || request.owner !== ctx.actor?.id || request.order !== args.schedule) return ok(null);
    return ok(row._id);
  },
});
