import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, mutation } from "../_generated/server";

export const add = internalMutation({
  docs: "Сохраняет новую идею",
  db: { write: ["ideas"] },
  args: { text: v.string(), area: v.string(), author: v.string() },
  handler: (ctx, args): Promise<Id<"ideas">> => ctx.db.insert("ideas", { ...args, status: "new" }),
});

export const posted = internalMutation({
  docs: "Запоминает сообщение, в котором опубликована идея",
  db: { write: ["ideas"] },
  args: { id: v.id("ideas"), messageId: v.number() },
  handler: (ctx, args) => ctx.db.patch("ideas", args.id, { messageId: args.messageId }),
});

/** Голос засчитывается один раз, сколько бы раз сотрудник ни нажал кнопку. */
export const vote = internalMutation({
  docs: "Засчитывает голос сотрудника за идею и возвращает число голосов",
  db: { read: ["ideas"], write: ["votes"] },
  args: { id: v.id("ideas"), userId: v.string(), messageId: v.number() },
  handler: async (ctx, args) => {
    const idea = await ctx.db.get("ideas", args.id);
    if (!idea || idea.messageId !== args.messageId) return null;
    const mine = await ctx.db
      .query("votes")
      .withIndex("by_idea", (q) => q.eq("idea", args.id).eq("userId", args.userId))
      .first();
    if (!mine) await ctx.db.insert("votes", { idea: args.id, userId: args.userId });
    const votes = await ctx.db.query("votes").withIndex("by_idea", (q) => q.eq("idea", args.id)).collect();
    return { votes: votes.length };
  },
});

export const accept = mutation({
  docs: "Принимает идею и ставит уведомление автору",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  db: { write: ["ideas"] },
  calls: ["notices.accepted"],
  args: { id: v.id("ideas") },
  handler: async (ctx, args): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Идеи принимает администратор пространства", { code: "forbidden", status: 403 });
    }
    const idea = await ctx.db.get("ideas", args.id);
    if (!idea || idea.status !== "new") return;
    await ctx.db.patch("ideas", args.id, { status: "accepted" });
    await ctx.scheduler.runAfter(0, internal.notices.accepted, { id: args.id });
  },
});

export const byId = internalQuery({
  docs: "Идея по id",
  db: { read: ["ideas"] },
  args: { id: v.id("ideas") },
  handler: (ctx, args) => ctx.db.get("ideas", args.id),
});
