import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee, requireManager, roleOf } from "./lib/access";

export const me = query({
  docs: "Кто открыл приложение и его роль в нём",
  callers: { iframe: true },
  db: { read: ["members"] },
  args: {},
  handler: async (ctx) => {
    const actor = requireEmployee(ctx);
    return { id: actor.id, role: await roleOf(ctx) };
  },
});

export const list = query({
  docs: "Сотрудники с ролью в приложении, только для руководителя",
  callers: { iframe: true },
  db: { read: ["members"] },
  args: {},
  handler: async (ctx) => {
    await requireManager(ctx);
    return ctx.db.query("members").take(500);
  },
});

export const grant = mutation({
  docs: "Делает сотрудника руководителем в приложении",
  callers: { iframe: true },
  db: { write: ["members"] },
  args: { user: v.string() },
  handler: async (ctx, args) => {
    await requireManager(ctx);
    if (!/^[1-9]\d*$/.test(args.user)) throw new AppError("Это не id сотрудника", { code: "bad_user", status: 422 });
    const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", args.user)).first();
    if (!member) await ctx.db.insert("members", { user: args.user, role: "manager" });
  },
});

export const revoke = mutation({
  docs: "Снимает с сотрудника роль руководителя",
  callers: { iframe: true },
  db: { write: ["members"] },
  args: { user: v.string() },
  handler: async (ctx, args) => {
    await requireManager(ctx);
    const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", args.user)).first();
    if (member) await ctx.db.delete("members", member._id);
  },
});
