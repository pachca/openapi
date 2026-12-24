import { PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job as defineJob, mutation, query, type Ctx } from "../_generated/server";
import { addDays, at, isWeekend, today } from "../shared/dates";
import { OPEN_STAGES, short } from "../shared/deals";

const HOUR_OF_DIGEST = 9;

/** Ближайшие 9 утра рабочего дня, которые ещё не наступили. */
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
  docs: "Запуск напоминаний по расписанию: ставит следующий запуск, потом рассылку",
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
  docs: "Пишет каждому ответственному в личку, какие дела по сделкам на сегодня и какие просрочены",
  pachca: { bot: ["messages:create"] },
  calls: ["digest.due"],
  args: {},
  handler: async (ctx): Promise<void> => {
    const day = today();
    for (const { owner, deals } of await ctx.runQuery(internal.digest.due, { day })) {
      const lines = deals.map((d) => {
        const when = d.stepOn === day ? "сегодня" : `просрочено с ${short(d.stepOn)}`;
        return `- [${d.company}](${ctx.app.url}/deals/${d.id}): ${d.step || "следующий шаг"}, ${when}`;
      });
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(owner), content: `Дела по сделкам на сегодня\n${lines.join("\n")}` } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, остальные напоминание получат
      }
    }
  },
});

/**
 * Утренние напоминания идут всегда, переключателя нет. Цепочку запускает первая сделка, а если запуск уже стоит в очереди, второй
 * цепочки не появится.
 */
export async function keepDigest(ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["digests"] }; scheduler: { bot: ["digest.tick"] } }>): Promise<void> {
  const digest = await ctx.db.query("digests").first();
  const job = digest?.job ? await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", digest.job!)).first() : null;
  if (job?.state === "pending") return;
  await plan(ctx, digest?._id ?? (await ctx.db.insert("digests", {})));
}

/** Сделки в работе, у которых шаг на этот день или раньше, по ответственным. */
export const due = query({
  docs: "Дела на сегодня и просроченные у каждого ответственного",
  db: { read: ["deals"] },
  args: { day: v.string() },
  handler: async (ctx, { day }) => {
    const byOwner = new Map<string, { id: Id<"deals">; company: string; step: string; stepOn: string }[]>();
    for (const stage of OPEN_STAGES) {
      for (const d of await ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", stage)).take(1000)) {
        if (!d.stepOn || d.stepOn > day) continue;
        byOwner.set(d.owner, [...(byOwner.get(d.owner) ?? []), { id: d._id, company: d.company, step: d.step ?? "", stepOn: d.stepOn }]);
      }
    }
    // Самое старое дело первым
    return [...byOwner].map(([owner, deals]) => ({ owner, deals: deals.sort((a, b) => a.stepOn.localeCompare(b.stepOn)) }));
  },
});
