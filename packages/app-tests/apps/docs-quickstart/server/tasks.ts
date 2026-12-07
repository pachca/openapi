import { AppError, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Дела сотрудника, новые сверху, до 100",
  callers: { iframe: true, api: true },
  db: { read: ["tasks"] },
  args: {},
  returns: v.array(doc(schema, "tasks")),
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Нужен сотрудник: откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const owner = ctx.actor.id;
    return ctx.db
      .query("tasks")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .order("desc")
      .take(100);
  },
});

export const add = mutation({
  docs: "Добавляет дело сотрудника, от 1 до 200 символов",
  callers: { iframe: true, api: true },
  db: { write: ["tasks"] },
  args: { text: v.string() },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Нужен сотрудник: откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) throw new AppError("Напишите от 1 до 200 символов", { code: "bad_text" });
    return ctx.db.insert("tasks", { text, done: false, owner: ctx.actor.id });
  },
});

export const toggle = mutation({
  docs: "Отмечает своё дело выполненным или снимает отметку",
  callers: { iframe: true },
  db: { write: ["tasks"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const task = await ctx.db.get("tasks", args.id);
    if (!task || task.owner !== ctx.actor?.id) throw new AppError("Этого дела уже нет", { code: "not_found", status: 404 });
    await ctx.db.patch("tasks", args.id, { done: !task.done });
  },
});
