import { type Result, type AppFailure, err, ok, cron, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";

const PORTION = 10;
const WEEK = 7 * 24 * 60 * 60 * 1000;

export const everyFiveMinutes = cron({
  name: "Обновить статистику рассылки",
  as: "bot",
  handler: internal.reach.refresh,
  args: {},
  interval: 5 * 60_000,
});

export const refresh = job({
  docs: "Узнаёт, кто прочитал сообщения рассылки и отметил их реакцией. За запуск проверяет десять сообщений",
  type: "action",
  pachca: { bot: ["messages:read", "reactions:read"] },
  calls: [internal.reach.oldest, internal.reach.save],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const runQueryResult = await ctx.runQuery(internal.reach.oldest, {});
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    for (const post of runQueryResult.value) {
      const path = { id: post.message };
      const listReadMembersResult = await ctx.pachca.bot.readMembers.listReadMembers({ path });
      if (listReadMembersResult.isErr()) {
        const e = listReadMembersResult.error;
        if (e instanceof PachcaError && e.status === 429) return ok(); // остальные проверит следующий запуск
        return err(e);
      }
      const { data: readers } = listReadMembersResult.value;
      const listReactionsResult = await ctx.pachca.bot.reactions.listReactions({ path });
      if (listReactionsResult.isErr()) {
        const e = listReactionsResult.error;
        if (e instanceof PachcaError && e.status === 429) return ok(); // остальные проверит следующий запуск
        return err(e);
      }
      const { data: reactions } = listReactionsResult.value;
      const runMutationResult = await ctx.runMutation(internal.reach.save, { id: post._id, readers: readers.length, reactions: reactions.length });
      if (runMutationResult.isErr()) return err(runMutationResult.error);
    }
    return ok();
  },
});

export const oldest = query({
  docs: "Свежие сообщения рассылки, которые не проверяли дольше всех",
  db: { read: ["posts"] },
  args: {},
  handler: (ctx) => ctx.db.query("posts").withIndex("by_checked", (q) => q.eq("fresh", true)).take(PORTION),
});

export const save = mutation({
  docs: "Записывает прочтения и реакции. Сообщение старше недели больше не проверяется",
  db: { write: ["posts"] },
  args: { id: v.id("posts"), readers: v.number(), reactions: v.number() },
  handler: async (ctx, { id, ...counts }) => {
    const post = await ctx.db.get("posts", id).unwrapOr(null);
    if (post) {
      const patchResult = await ctx.db.patch("posts", id, { ...counts, checkedAt: Date.now(), fresh: post.sentAt > Date.now() - WEEK });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
