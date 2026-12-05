import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { MAX_LENGTH } from "../shared/board";
import { employee, isAdmin } from "./lib/access";
import { namesOf } from "./people";

/** Двести идей: последние или самые популярные. */
export const list = query({
  docs: "Двести идей, последние или самые популярные, с именем автора и своим голосом",
  callers: { iframe: true },
  db: { read: ["ideas", "votes", "people"] },
  args: { byVotes: v.boolean() },
  handler: async (ctx, { byVotes }) => {
    const { id } = employee(ctx.actor);
    const all = ctx.db.query("ideas");
    const ideas = await (byVotes ? all.withIndex("by_votes") : all).order("desc").take(200);
    const names = await namesOf(ctx, ideas.map((idea) => idea.author));
    const votes = await ctx.db.query("votes").withIndex("by_user", (q) => q.eq("userId", id)).order("desc").take(1000);
    const mine = new Set(votes.map((vote) => vote.idea));
    return ideas.map((idea) => ({ ...idea, authorName: names.get(idea.author) ?? "", voted: mine.has(idea._id) }));
  },
});

export const add = mutation({
  docs: "Добавляет идею от имени сотрудника",
  callers: { iframe: true },
  db: { write: ["ideas"] },
  args: { text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const { id } = employee(ctx.actor);
    const text = args.text.trim();
    if (!text || text.length > MAX_LENGTH) throw new AppError(`Идея до ${MAX_LENGTH} символов`, { code: "bad_text" });
    await ctx.db.insert("ideas", { text, author: id, votes: 0 });
  },
});

/** Голос ставится и снимается одной кнопкой. Два нажатия подряд второго голоса не дадут. */
export const vote = mutation({
  docs: "Ставит или снимает голос сотрудника за идею",
  callers: { iframe: true },
  db: { write: ["ideas", "votes"] },
  args: { id: v.id("ideas") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const idea = await ctx.db.get("ideas", id);
    if (!idea) throw new AppError("Идею удалили", { code: "not_found", status: 404 });
    const known = await ctx.db.query("votes").withIndex("by_idea", (q) => q.eq("idea", id).eq("userId", me.id)).first();
    if (known) await ctx.db.delete("votes", known._id);
    else await ctx.db.insert("votes", { idea: id, userId: me.id });
    await ctx.db.patch("ideas", id, { votes: idea.votes + (known ? -1 : 1) });
  },
});

/** Автор убирает свою идею, администратор пространства любую. */
export const remove = mutation({
  docs: "Удаляет идею: автор свою, администратор любую. Голоса удаляются следом",
  callers: { iframe: true },
  db: { write: ["ideas"] },
  calls: ["ideas.sweep"],
  args: { id: v.id("ideas") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const idea = await ctx.db.get("ideas", id);
    if (!idea) return;
    if (idea.author !== me.id && !isAdmin(me)) throw new AppError("Удалить можно только свою идею", { code: "forbidden", status: 403 });
    await ctx.db.delete("ideas", id);
    await ctx.scheduler.runAfter(0, internal.ideas.sweep, { idea: id });
  },
});

/** Голоса удалённой идеи: порцию за запуск, чтобы уложиться во время мутации. */
export const sweep = internalMutation({
  docs: "Удаляет порцию голосов удалённой идеи и ставит следующую",
  db: { write: ["votes"] },
  calls: ["ideas.sweep"],
  args: { idea: v.id("ideas") },
  handler: async (ctx, { idea }): Promise<void> => {
    const rows = await ctx.db.query("votes").withIndex("by_idea", (q) => q.eq("idea", idea)).take(200);
    for (const row of rows) await ctx.db.delete("votes", row._id);
    if (rows.length === 200) await ctx.scheduler.runAfter(0, internal.ideas.sweep, { idea });
  },
});
