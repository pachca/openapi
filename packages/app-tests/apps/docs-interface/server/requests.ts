import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = ctx;
    if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    return ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", actor.id))
      .order("desc")
      .take(100);
  },
});

export const get = query({
  args: { id: v.id("requests") },
  handler: async (ctx, { id }) => {
    const request = await ctx.db.get("requests", id);
    return request && request.owner === ctx.actor?.id ? request : null;
  },
});

export const add = mutation({
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!title.trim()) throw new AppError("Напишите, что купить", { code: "empty_title" });
    if (title.length > 200) throw new AppError("Не больше 200 символов", { code: "title_too_long" });
    return ctx.db.insert("requests", { title: title.trim(), done: false, owner: ctx.actor.id });
  },
});

export const setDone = mutation({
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
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const request = await ctx.db.get("requests", id);
    if (!request || request.owner !== ctx.actor?.id) {
      throw new AppError("Заявки нет", { code: "request_not_found", status: 404 });
    }
    if (request.order) throw new AppError("Заказ уже отправлен", { code: "already_ordered", status: 409 });
    const order = await ctx.scheduler.runAfter(0, internal.catalog.order, { title: request.title });
    await ctx.db.patch("requests", id, { order });
  },
});
