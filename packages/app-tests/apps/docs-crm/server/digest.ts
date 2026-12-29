import { type Result, type AppFailure, err, ok, cron, PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { OFFSET_HOURS, today } from "../shared/dates";
import { OPEN_STAGES, short } from "../shared/deals";

const HOUR_OF_DIGEST = 9;

/** По будням в 9 утра. Расписание считается в UTC, поэтому час команды переведён. */
export const morning = cron({
  name: "Утренние дела по сделкам",
  as: "bot",
  handler: internal.digest.post,
  args: {},
  cron: `0 ${HOUR_OF_DIGEST - OFFSET_HOURS} * * 1-5`,
});

export const post = job({
  docs: "Пишет каждому ответственному в личку, какие дела по сделкам на сегодня и какие просрочены",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.digest.due],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const day = today();
    const runQueryResult = await ctx.runQuery(internal.digest.due, { day });
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    for (const { owner, deals } of runQueryResult.value) {
      const lines = deals.map((d) => {
        const when = d.stepOn === day ? "сегодня" : `просрочено с ${short(d.stepOn)}`;
        return `- [${d.company}](${ctx.app.url}/deals/${d.id}): ${d.step || "следующий шаг"}, ${when}`;
      });
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({
        body: { message: { entityType: "user", entityId: Number(owner), content: `Дела по сделкам на сегодня\n${lines.join("\n")}` } },
      });
      if (createMessageResult.isErr()) {
        const e = createMessageResult.error;
        if (!(e instanceof PachcaError)) return err(e); // одному написать не удалось, остальные напоминание получат
      }
    }
    return ok();
  },
});

/** Сделки в работе, у которых шаг на этот день или раньше, по ответственным. */
export const due = query({
  docs: "Дела на сегодня и просроченные у каждого ответственного",
  db: { read: ["deals"] },
  args: { day: v.string() },
  handler: async (ctx, { day }) => {
    const byOwner = new Map<string, { id: Id<"deals">; company: string; step: string; stepOn: string }[]>();
    for (const stage of OPEN_STAGES) {
      for (const d of await ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", stage)).take(1000).unwrapOr([])) {
        if (!d.stepOn || d.stepOn > day) continue;
        byOwner.set(d.owner, [...(byOwner.get(d.owner) ?? []), { id: d._id, company: d.company, step: d.step ?? "", stepOn: d.stepOn }]);
      }
    }
    // Самое старое дело первым
    return ok([...byOwner].map(([owner, deals]) => ({ owner, deals: deals.sort((a, b) => a.stepOn.localeCompare(b.stepOn)) })));
  },
});
