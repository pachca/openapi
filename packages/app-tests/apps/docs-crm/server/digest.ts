import { cron, err, ok, PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { OFFSET_HOURS, today } from "../shared/dates";
import { OPEN_STAGES, short } from "../shared/deals";

const HOUR_OF_DIGEST = 9;
/** Порция укладывается в пять секунд обработчика, остаток отправляет следующий шаг. */
const PORTION = 10;
const PAUSE_MS = 60_000;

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
  calls: [internal.digest.due],
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const day = today();
    const found = await ctx.runQuery(internal.digest.due, { day });
    if (found.isErr()) return err(found.error);
    const messages = found.value.map(({ owner, deals }) => {
      const lines = deals.map((d) => {
        const when = d.stepOn === day ? "сегодня" : `просрочено с ${short(d.stepOn)}`;
        return `- [${d.company}](${ctx.app.url}/deals/${d.id}): ${d.step || "следующий шаг"}, ${when}`;
      });
      return { userId: owner, content: `Дела по сделкам на сегодня\n${lines.join("\n")}` };
    });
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
            body: { message: { entityType: "user", entityId: Number(userId), content } },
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
