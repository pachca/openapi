import { PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job as defineJob, mutation, query, type Ctx } from "../_generated/server";
import { addDays, at, isWeekend, today } from "../shared/dates";

const HOUR_OF_DIGEST = 10;

/** Ближайшие 10 утра рабочего дня, которые ещё не наступили. */
function nextMorning(): number {
  let day = today();
  while (isWeekend(day) || at(day, HOUR_OF_DIGEST) <= Date.now()) day = addDays(day, 1);
  return at(day, HOUR_OF_DIGEST);
}

async function plan(ctx: Ctx<{ db: { write: ["digests"] }; scheduler: { bot: ["digest.tick"] } }>, id: Id<"digests">): Promise<void> {
  // ставит следующий запуск и запоминает его номер
  const job = await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", at: nextMorning(), handler: internal.digest.tick, args: { id } });
  await ctx.db.patch("digests", id, { job });
}

export const tick = mutation({
  docs: "Запуск сводки по расписанию: ставит следующий запуск, потом рассылку",
  db: { write: ["digests"] },
  scheduler: { bot: ["digest.tick", "digest.post"] },
  args: { id: v.id("digests") },
  handler: async (ctx, args): Promise<void> => {
    if (!(await ctx.db.get("digests", args.id))) return; // цепочку завели заново
    await plan(ctx, args.id); // сначала следующий запуск
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.digest.post, args: {} }); // потом работа
  },
});

export const post = defineJob({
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
export async function keepDigest(ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["digests"] }; scheduler: { bot: ["digest.tick"] } }>): Promise<void> {
  const digest = await ctx.db.query("digests").first();
  const job = digest?.job ? await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", digest.job!)).first() : null;
  if (job?.state === "pending") return;
  await plan(ctx, digest?._id ?? (await ctx.db.insert("digests", {})));
}

export const waiting = query({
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
