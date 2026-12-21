import { PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, type Ctx } from "../_generated/server";
import { addDays, at, isWeekend, today } from "../shared/dates";

const HOUR_OF_DIGEST = 10;

/** Ближайшие 10 утра рабочего дня, которые ещё не наступили. */
function nextMorning(): number {
  let day = today();
  while (isWeekend(day) || at(day, HOUR_OF_DIGEST) <= Date.now()) day = addDays(day, 1);
  return at(day, HOUR_OF_DIGEST);
}

async function plan(ctx: Ctx<{ db: { write: ["digests"] }; calls: ["digest.tick"] }>, id: Id<"digests">): Promise<void> {
  // ставит следующий запуск и запоминает его номер
  const job = await ctx.scheduler.runAt(nextMorning(), internal.digest.tick, { id });
  await ctx.db.patch("digests", id, { job });
}

export const tick = internalMutation({
  docs: "Запуск сводки по расписанию: ставит следующий запуск, потом рассылку",
  db: { write: ["digests"] },
  calls: ["digest.tick", "digest.post"],
  args: { id: v.id("digests") },
  handler: async (ctx, args): Promise<void> => {
    if (!(await ctx.db.get("digests", args.id))) return; // цепочку завели заново
    await plan(ctx, args.id); // сначала следующий запуск
    await ctx.scheduler.runAfter(0, internal.digest.post, {}); // потом работа
  },
});

export const post = internalAction({
  docs: "Пишет каждому согласующему, сколько заявок ждёт его решения",
  pachca: { bot: ["messages:create"] },
  calls: ["digest.waiting"],
  args: {},
  handler: async (ctx): Promise<void> => {
    for (const { userId, count } of await ctx.runQuery(internal.digest.waiting, {})) {
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: {
            message: {
              entityType: "user",
              entityId: Number(userId),
              content: `Заявок ждёт вашего решения: ${count}`,
              buttons: [[{ text: "Открыть заявки", url: `${ctx.app.url}/requests?whose=approve` }]],
            },
          },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, остальные сводку получат
      }
    }
  },
});

/**
 * Утренняя сводка идёт всегда, переключателя нет. Цепочку запускает первая заявка, а если запуск уже стоит в очереди, второй
 * цепочки не появится.
 */
export async function keepDigest(ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["digests"] }; calls: ["digest.tick"] }>): Promise<void> {
  const digest = await ctx.db.query("digests").first();
  const job = digest?.job ? await ctx.db.get("_scheduled", digest.job) : null;
  if (job?.state === "pending") return;
  await plan(ctx, digest?._id ?? (await ctx.db.insert("digests", {})));
}

export const waiting = internalQuery({
  docs: "Сколько заявок ждёт решения у каждого согласующего",
  db: { read: ["approvals"] },
  args: {},
  handler: async (ctx) => {
    const counts = new Map<string, number>();
    for (const step of await ctx.db.query("approvals").withIndex("by_state", (q) => q.eq("state", "waiting")).take(1000)) {
      counts.set(step.userId, (counts.get(step.userId) ?? 0) + 1);
    }
    return [...counts].map(([userId, count]) => ({ userId, count }));
  },
});
