import { PachcaError, v, type Id, type MutationCtx } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import type schema from "../schema";
import { addDays, at, isWeekend, today } from "../shared/dates";
import { admin } from "./lib/access";

const HOUR_OF_DIGEST = 10;

/** Ближайшие 10 утра рабочего дня, которые ещё не наступили. */
function nextMorning(): number {
  let day = today();
  while (isWeekend(day) || at(day, HOUR_OF_DIGEST) <= Date.now()) day = addDays(day, 1);
  return at(day, HOUR_OF_DIGEST);
}

async function plan(ctx: MutationCtx<typeof schema>, id: Id<"digests">): Promise<void> {
  // ставит следующий запуск и запоминает его номер
  const job = await ctx.scheduler.runAt(nextMorning(), internal.digest.tick, { id });
  await ctx.db.patch("digests", id, { job });
}

export const tick = internalMutation({
  args: { id: v.id("digests") },
  handler: async (ctx, args): Promise<void> => {
    if (!(await ctx.db.get("digests", args.id))) return; // сводку выключили или включили заново
    await plan(ctx, args.id); // сначала следующий запуск
    await ctx.scheduler.runAfter(0, internal.digest.post, {}); // потом работа
  },
});

export const post = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    for (const { userId, count } of await ctx.runQuery(internal.digest.waiting, {})) {
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content: `Заявок ждёт решения: ${count}\n${ctx.app.url}` } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, остальные сводку получат
      }
    }
  },
});

/** Включить или выключить. Прежний запуск снимаем, поэтому второй цепочки не появится. */
export const toggle = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, args): Promise<void> => {
    admin(ctx.actor);
    const old = await ctx.db.query("digests").first();
    if (old?.job) await ctx.scheduler.cancel(old.job);
    if (old) await ctx.db.delete("digests", old._id);
    if (args.on) await plan(ctx, await ctx.db.insert("digests", {}));
  },
});

export const status = query({
  args: {},
  handler: async (ctx) => {
    admin(ctx.actor);
    const digest = await ctx.db.query("digests").first();
    const job = digest?.job ? await ctx.db.get("_scheduled", digest.job) : null;
    return { on: job?.state === "pending" };
  },
});

export const waiting = internalQuery({
  args: {},
  handler: async (ctx) => {
    const approvers = await ctx.db.query("approvers").withIndex("by_user").take(200);
    const counts: { userId: string; count: number }[] = [];
    for (const { userId } of approvers) {
      const rows = await ctx.db.query("requests").withIndex("by_approver", (q) => q.eq("approver", userId).eq("status", "new")).take(100);
      if (rows.length > 0) counts.push({ userId, count: rows.length });
    }
    return counts;
  },
});
