import { err, ok, doc, v, type Id } from "@pachca/app-sdk/server";
import { job, mutation, query } from "../_generated/server";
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

export const order = job({
  docs: "Отправляет поставщику заказ по своей заявке, второй раз не отправит",
  type: "mutation",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request || request.owner !== ctx.actor?.id) {
      return err({ code: "request_not_found", status: 404, message: "Заявки нет" });
    }
    if (request.order) return err({ code: "already_ordered", status: 409, message: "Заказ уже отправлен" });
    // Запуск идёт от имени сотрудника, поэтому по номеру его увидит useJobStatus
    const patchResult = await ctx.db.patch("requests", id, { order: ctx.job.id as Id<"_scheduled"> });
    if (patchResult.isErr()) return err(patchResult.error);
    return ctx.job.next("send", { title: request.title });
  },
  steps: {
    send: {
      docs: "Передаёт заказ поставщику",
      type: "action",
      fetch: ["api.example.com"],
      args: { title: v.string() },
      handler: async (ctx, { title }) => {
        const resResult = await ctx.fetch("https://api.example.com/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title }),
        });
        if (resResult.isErr()) return err(resResult.error);
        if (!resResult.value.ok) return err({ code: "order_rejected", message: "Поставщик не принял заказ" });
        return ok(null);
      },
    },
  },
});
