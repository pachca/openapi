import { cron, PachcaError, v } from "@pachca/app-sdk/server";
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
  handler: async (ctx): Promise<void> => {
    for (const post of await ctx.runQuery(internal.reach.oldest, {})) {
      try {
        const path = { id: post.message };
        const { data: readers } = await ctx.pachca.bot.readMembers.listReadMembers({ path });
        const { data: reactions } = await ctx.pachca.bot.reactions.listReactions({ path });
        await ctx.runMutation(internal.reach.save, { id: post._id, readers: readers.length, reactions: reactions.length });
      } catch (e) {
        if (e instanceof PachcaError && e.status === 429) return; // остальные проверит следующий запуск
        throw e;
      }
    }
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
    const post = await ctx.db.get("posts", id);
    if (post) await ctx.db.patch("posts", id, { ...counts, checkedAt: Date.now(), fresh: post.sentAt > Date.now() - WEEK });
  },
});
