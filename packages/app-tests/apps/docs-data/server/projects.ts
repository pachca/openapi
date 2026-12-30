import { err, ok, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Проекты сотрудника, новые сверху, до 50",
  callers: { ui: true, api: true },
  db: { read: ["projects"] },
  args: {},
  returns: v.array(doc(schema, "projects")),
  handler: async (ctx) => {
    const me = ctx.actor?.id;
    if (!me) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    return ctx.db
      .query("projects")
      .withIndex("by_owner", (q) => q.eq("owner", me))
      .order("desc")
      .take(50);
  },
});

export const add = mutation({
  docs: "Создаёт проект с названием от 1 до 100 символов",
  callers: { ui: true, api: true },
  db: { write: ["projects"] },
  args: { title: v.string() },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const me = ctx.actor?.id;
    if (!me) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const title = args.title.trim();
    if (!title || title.length > 100) return err({ code: "bad_title", status: 422, message: "Название от 1 до 100 символов" });
    return ctx.db.insert("projects", { title, owner: me });
  },
});

export const taskCount = query({
  docs: "Сколько задач в своём проекте, по счётчику. Для чужого проекта null",
  callers: { ui: true },
  db: { read: ["projects", "counters"] },
  args: { id: v.id("projects") },
  handler: async (ctx, args) => {
    const project = await ctx.db.get("projects", args.id).unwrapOr(null);
    if (!project || project.owner !== ctx.actor?.id) return ok(null);
    const row = await ctx.db.query("counters").withIndex("by_key", (q) => q.eq("key", `tasks:${args.id}`)).first().unwrapOr(null);
    return ok(row?.value ?? 0);
  },
});
