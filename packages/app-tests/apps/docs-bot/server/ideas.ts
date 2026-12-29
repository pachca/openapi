import { type Result, type AppFailure, ok, err, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";

export const add = mutation({
  docs: "Сохраняет новую идею",
  db: { write: ["ideas"] },
  args: { text: v.string(), area: v.string(), author: v.string() },
  handler: async (ctx, args): Promise<Result<Id<"ideas">, AppFailure>> => ctx.db.insert("ideas", { ...args, status: "new" }),
});

export const posted = mutation({
  docs: "Запоминает сообщение, в котором опубликована идея",
  db: { write: ["ideas"] },
  args: { id: v.id("ideas"), messageId: v.number() },
  handler: (ctx, args) => ctx.db.patch("ideas", args.id, { messageId: args.messageId }),
});

/** Голос засчитывается один раз, сколько бы раз сотрудник ни нажал кнопку. */
export const vote = mutation({
  docs: "Засчитывает голос сотрудника за идею под сообщением и возвращает число голосов",
  db: { read: ["ideas"], write: ["votes"] },
  args: { messageId: v.number(), userId: v.string() },
  handler: async (ctx, args) => {
    const idea = await ctx.db.query("ideas").withIndex("by_message", (q) => q.eq("messageId", args.messageId)).first().unwrapOr(null);
    if (!idea) return ok(null);
    const mine = await ctx.db
      .query("votes")
      .withIndex("by_idea", (q) => q.eq("idea", idea._id).eq("userId", args.userId))
      .first().unwrapOr(null);
    if (!mine) {
      const insertResult = await ctx.db.insert("votes", { idea: idea._id, userId: args.userId });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok((await ctx.db.query("votes").withIndex("by_idea", (q) => q.eq("idea", idea._id)).collect().unwrapOr([])).length);
  },
});

export const accept = mutation({
  docs: "Принимает идею и ставит уведомление автору",
  callers: { ui: true },
  db: { write: ["ideas"] },
  schedules: { bot: [internal.notices.accepted] },
  args: { id: v.id("ideas") },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Идеи принимает администратор пространства" });
    }
    const idea = await ctx.db.get("ideas", args.id).unwrapOr(null);
    if (!idea || idea.status !== "new") return ok();
    const patchResult = await ctx.db.patch("ideas", args.id, { status: "accepted" });
    if (patchResult.isErr()) return err(patchResult.error);
    const createResult = await ctx.schedules.create({
      name: "Сообщить автору о принятой идее",
      as: "bot",
      handler: internal.notices.accepted,
      args: { id: args.id },
      delay: 0,
    });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

export const byId = query({
  docs: "Идея по id",
  db: { read: ["ideas"] },
  args: { id: v.id("ideas") },
  handler: (ctx, args) => ctx.db.get("ideas", args.id),
});
