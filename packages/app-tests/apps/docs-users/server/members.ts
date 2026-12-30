import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee, requireManager, roleOf } from "./lib/access";

export const me = query({
  docs: "Кто открыл приложение и его роль в нём",
  callers: { ui: true },
  db: { read: ["members"] },
  args: {},
  handler: async (ctx) => {
    const actorResult = requireEmployee(ctx);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    const roleOfResult = await roleOf(ctx);
    if (roleOfResult.isErr()) return err(roleOfResult.error);
    return ok({ id: actor.id, role: roleOfResult.value });
  },
});

export const list = query({
  docs: "Сотрудники с ролью в приложении, только для руководителя",
  callers: { ui: true },
  db: { read: ["members"] },
  args: {},
  handler: async (ctx) => {
    const requireManagerResult = await requireManager(ctx);
    if (requireManagerResult.isErr()) return err(requireManagerResult.error);
    return ctx.db.query("members").take(500);
  },
});

export const grant = mutation({
  docs: "Делает сотрудника руководителем в приложении",
  callers: { ui: true },
  db: { write: ["members"] },
  args: { user: v.string() },
  handler: async (ctx, args) => {
    const requireManagerResult = await requireManager(ctx);
    if (requireManagerResult.isErr()) return err(requireManagerResult.error);
    if (!/^[1-9]\d*$/.test(args.user)) return err({ code: "bad_user", status: 422, message: "Это не id сотрудника" });
    const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", args.user)).first().unwrapOr(null);
    if (!member) {
      const insertResult = await ctx.db.insert("members", { user: args.user, role: "manager" });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});

export const revoke = mutation({
  docs: "Снимает с сотрудника роль руководителя",
  callers: { ui: true },
  db: { write: ["members"] },
  args: { user: v.string() },
  handler: async (ctx, args) => {
    const requireManagerResult = await requireManager(ctx);
    if (requireManagerResult.isErr()) return err(requireManagerResult.error);
    const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", args.user)).first().unwrapOr(null);
    if (member) {
      const deleteResult = await ctx.db.delete("members", member._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
