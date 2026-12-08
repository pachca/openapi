import { AppError, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const DEFAULT_PRIORITY = 3;

export const list = query({
  docs: "Задачи сотрудника, новые сверху, до 100",
  callers: { iframe: true, api: true },
  db: { read: ["tasks"] },
  args: {},
  returns: v.array(v.object({ ...doc(schema, "tasks").fields, priority: v.number() })),
  handler: async (ctx) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_owner", (q) => q.eq("owner", me))
      .order("desc")
      .take(100);
    return tasks.map((task) => ({ ...task, priority: task.priority ?? DEFAULT_PRIORITY }));
  },
});

export const add = mutation({
  docs: "Добавляет задачу сотрудника с приоритетом",
  callers: { iframe: true, api: true },
  db: { write: ["tasks"] },
  args: { title: v.string(), priority: v.optional(v.number()) },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const title = args.title.trim();
    if (!title) throw new AppError("Введите название", { code: "bad_title", status: 422 });
    return ctx.db.insert("tasks", { owner: me, title, priority: args.priority ?? DEFAULT_PRIORITY });
  },
});
