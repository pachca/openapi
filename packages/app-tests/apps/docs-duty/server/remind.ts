import { cron, err, ok, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { addDays, OFFSET_HOURS, today } from "../shared/dates";
import { hoursName, periodName, REMIND_HOUR } from "../shared/shifts";

/** Порция укладывается в пять секунд обработчика, остаток отправляет следующий шаг. */
const PORTION = 10;
const PAUSE_MS = 60_000;

/** Каждое утро, отдельной настройки нет. Расписание считается в UTC, поэтому час команды переведён. */
export const morning = cron({
  name: "Напоминание накануне дежурства",
  as: "bot",
  handler: internal.remind.post,
  args: {},
  cron: `0 ${REMIND_HOUR - OFFSET_HOURS} * * *`,
});

export const tomorrow = query({
  docs: "Дежурства, которые начинаются завтра, во всех командах",
  db: { read: ["teams", "shifts"] },
  args: {},
  handler: async (ctx) => {
    const day = addDays(today(), 1);
    const teams = await ctx.db.query("teams").take(20).unwrapOr([]);
    const found = await Promise.all(
      teams.map(async (team) => {
        const shifts = await ctx.db.query("shifts").withIndex("by_team", (q) => q.eq("team", team._id).eq("month", day.slice(0, 7))).take(100).unwrapOr([]);
        return shifts.filter((x) => x.from === day).map((x) => ({ userId: x.userId, team: team.name, from: x.from, to: x.to, hours: hoursName(x) }));
      })
    );
    return ok(found.flat());
  },
});

export const post = job({
  docs: "Пишет каждому, кто завтра заступает на дежурство",
  type: "action",
  calls: [internal.remind.tomorrow],
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const found = await ctx.runQuery(internal.remind.tomorrow, {});
    if (found.isErr()) return err(found.error);
    const messages = found.value.map((shift) => ({
      userId: shift.userId,
      content: `Завтра вы дежурите в команде «${shift.team}»: ${periodName(shift.from, shift.to)}, ${shift.hours}. Если не получится, попросите замену в графике.`,
    }));
    return ctx.job.next("portion", { messages, attempt: 1 });
  },
  steps: {
    portion: {
      docs: "Отправляет одну порцию напоминаний",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { messages: v.array(v.object({ userId: v.string(), content: v.string() })), attempt: v.number() },
      handler: async (ctx, { messages, attempt }) => {
        for (const [i, { userId, content }] of messages.slice(0, PORTION).entries()) {
          const sent = await ctx.pachca.bot.messages.createMessage({
            body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Открыть график", url: ctx.app.url }]] } },
          });
          if (sent.isOk()) continue;
          const e = sent.error;
          if (!(e instanceof PachcaError)) return err(e);
          if (e.status !== 429) continue; // одному написать не удалось, остальные напоминание получат
          // Слишком часто: остаток отправим через минуту, не больше пяти попыток
          return attempt < 5 ? ctx.job.next("portion", { messages: messages.slice(i), attempt: attempt + 1 }, { delay: PAUSE_MS }) : ok(null);
        }
        const rest = messages.slice(PORTION);
        return rest.length ? ctx.job.next("portion", { messages: rest, attempt }) : ok(null);
      },
    },
  },
});
