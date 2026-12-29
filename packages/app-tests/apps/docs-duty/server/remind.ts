import { ok, type Result, type AppFailure, err, cron, PachcaError } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { addDays, OFFSET_HOURS, today } from "../shared/dates";
import { hoursName, periodName, REMIND_HOUR } from "../shared/shifts";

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
  pachca: { bot: ["messages:create"] },
  calls: [internal.remind.tomorrow],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const runQueryResult = await ctx.runQuery(internal.remind.tomorrow, {});
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    for (const shift of runQueryResult.value) {
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(shift.userId),
            content: `Завтра вы дежурите в команде «${shift.team}»: ${periodName(shift.from, shift.to)}, ${shift.hours}. Если не получится, попросите замену в графике.`,
            buttons: [[{ text: "Открыть график", url: ctx.app.url }]],
          },
        },
      });
      if (createMessageResult.isErr()) {
        const e = createMessageResult.error;
        if (!(e instanceof PachcaError)) return err(e); // одному написать не удалось, остальные напоминание получат
      }
    }
    return ok();
  },
});
