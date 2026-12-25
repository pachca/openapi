import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job as defineJob, mutation, query, type Ctx } from "../_generated/server";
import { addDays, today } from "../shared/dates";
import { hoursName, nextMorning, periodName } from "../shared/shifts";

/**
 * Напоминание накануне дежурства идёт всегда, отдельной настройки нет. Цепочка одна на приложение: её запускает первая команда,
 * а когда команд не осталось, она кончается сама.
 */
export async function keepReminding(ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["reminders"] }; scheduler: { bot: ["remind.tick"] } }>): Promise<void> {
  const chain = await ctx.db.query("reminders").first();
  const job = chain?.job ? await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", chain.job!)).first() : null;
  if (job?.state === "pending") return;
  const row = chain?._id ?? (await ctx.db.insert("reminders", {}));
  await ctx.db.patch("reminders", row, { job: await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", at: nextMorning(), handler: internal.remind.tick, args: { id: row } }) });
}

/** Запуск по расписанию: ставит завтрашний запуск, потом рассылку. Команд не осталось: цепочка кончается. */
export const tick = mutation({
  docs: "Каждое утро ставит следующий запуск и рассылку напоминаний",
  db: { read: ["teams"], write: ["reminders"] },
  scheduler: { bot: ["remind.tick", "remind.post"] },
  args: { id: v.id("reminders") },
  handler: async (ctx, { id }): Promise<void> => {
    if (!(await ctx.db.get("reminders", id))) return;
    const teams = await ctx.db.query("teams").take(20);
    if (!teams.length) {
      await ctx.db.delete("reminders", id);
      return;
    }
    await ctx.db.patch("reminders", id, { job: await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", at: nextMorning(), handler: internal.remind.tick, args: { id } }) }); // сначала следующий запуск
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.remind.post, args: {} }); // потом работа
  },
});

export const tomorrow = query({
  docs: "Дежурства, которые начинаются завтра, во всех командах",
  db: { read: ["teams", "shifts"] },
  args: {},
  handler: async (ctx) => {
    const day = addDays(today(), 1);
    const teams = await ctx.db.query("teams").take(20);
    const found = await Promise.all(
      teams.map(async (team) => {
        const shifts = await ctx.db.query("shifts").withIndex("by_team", (q) => q.eq("team", team._id).eq("month", day.slice(0, 7))).take(100);
        return shifts.filter((x) => x.from === day).map((x) => ({ userId: x.userId, team: team.name, from: x.from, to: x.to, hours: hoursName(x) }));
      })
    );
    return found.flat();
  },
});

export const post = defineJob({
  docs: "Пишет каждому, кто завтра заступает на дежурство",
  pachca: { bot: ["messages:create"] },
  calls: ["remind.tomorrow"],
  args: {},
  handler: async (ctx): Promise<void> => {
    for (const shift of await ctx.runQuery(internal.remind.tomorrow, {})) {
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: {
            message: {
              entityType: "user",
              entityId: Number(shift.userId),
              content: `Завтра вы дежурите в команде «${shift.team}»: ${periodName(shift.from, shift.to)}, ${shift.hours}. Если не получится, попросите замену в графике.`,
              buttons: [[{ text: "Открыть график", url: ctx.app.url }]],
            },
          },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, остальные напоминание получат
      }
    }
  },
});
