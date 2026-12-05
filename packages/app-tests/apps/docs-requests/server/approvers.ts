import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, mutation, query } from "../_generated/server";
import { admin, employee, isAdmin } from "./lib/access";
import { canApprove, fullName } from "./lib/people";

export const me = query({
  docs: "Кто открыл приложение: согласующий ли он и администратор ли",
  callers: { iframe: true },
  db: { read: ["approvers"] },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    const approver = await ctx.db.query("approvers").withIndex("by_user", (q) => q.eq("userId", id)).first();
    return { id, isApprover: approver !== null, isAdmin: isAdmin(ctx.actor) };
  },
});

export const list = query({
  docs: "Согласующие, до 200",
  callers: { iframe: true },
  db: { read: ["approvers"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    return ctx.db.query("approvers").withIndex("by_user").take(200);
  },
});

export const search = action({
  docs: "Ищет в Пачке сотрудников, которых можно назначить согласующими",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  pachca: { bot: ["users:read"] },
  args: { text: v.string() },
  handler: async (ctx, args) => {
    admin(ctx.actor);
    if (!args.text.trim()) return [];
    const { data } = await ctx.pachca.bot.users.listUsers({ query: { query: args.text.trim(), limit: 10 } });
    return data.filter(canApprove).map((u) => ({ userId: String(u.id), name: fullName(u), title: u.title ?? "" }));
  },
});

/** Имя и роль берём из Пачки, а не из аргументов: то, что прислал фронт, мог подменить тот, кто его открыл. */
export const add = action({
  docs: "Назначает сотрудника согласующим, имя берёт из Пачки",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  pachca: { bot: ["users:read"] },
  calls: ["approvers.save"],
  args: { userId: v.string() },
  handler: async (ctx, args): Promise<void> => {
    admin(ctx.actor);
    try {
      const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(args.userId) } });
      if (!canApprove(user)) throw new AppError("Согласующим может быть только сотрудник", { code: "bad_approver" });
      await ctx.runMutation(internal.approvers.save, { userId: String(user.id), name: fullName(user) });
    } catch (e) {
      if (e instanceof PachcaError && e.status === 404) throw new AppError("Сотрудник не найден", { code: "not_found", status: 404 });
      throw e;
    }
  },
});

export const save = internalMutation({
  docs: "Добавляет согласующего или обновляет его имя",
  db: { write: ["approvers"] },
  args: { userId: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const known = await ctx.db.query("approvers").withIndex("by_user", (q) => q.eq("userId", args.userId)).first();
    if (known) await ctx.db.patch("approvers", known._id, { name: args.name });
    else await ctx.db.insert("approvers", args);
  },
});

export const remove = mutation({
  docs: "Убирает сотрудника из согласующих",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  db: { write: ["approvers"] },
  args: { id: v.id("approvers") },
  handler: async (ctx, args) => {
    admin(ctx.actor);
    await ctx.db.delete("approvers", args.id);
  },
});
