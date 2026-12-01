import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    return ctx.db
      .query("projects")
      .withIndex("by_owner", (q) => q.eq("owner", me))
      .order("desc")
      .take(50);
  },
});

export const add = mutation({
  args: { title: v.string() },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const title = args.title.trim();
    if (!title || title.length > 100) throw new AppError("Название от 1 до 100 символов", { code: "bad_title", status: 422 });
    return ctx.db.insert("projects", { title, owner: me });
  },
});

export const taskCount = query({
  args: { id: v.id("projects") },
  handler: async (ctx, args) => {
    const project = await ctx.db.get("projects", args.id);
    if (!project || project.owner !== ctx.actor?.id) return null;
    const row = await ctx.db.query("counters").withIndex("by_key", (q) => q.eq("key", `tasks:${args.id}`)).first();
    return row?.value ?? 0;
  },
});
