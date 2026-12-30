import { cron, err, ok, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { OFFSET_HOURS } from "../shared/dates";

const HOUR_OF_DIGEST = 10;
/** Порция укладывается в пять секунд обработчика, остаток отправляет следующий шаг. */
const PORTION = 10;
const PAUSE_MS = 60_000;

/** По будням в 10 утра. Расписание считается в UTC, поэтому час команды переведён. */
export const morning = cron({
  name: "Утренняя сводка по заявкам",
  as: "bot",
  handler: internal.digest.post,
  args: {},
  cron: `0 ${HOUR_OF_DIGEST - OFFSET_HOURS} * * 1-5`,
});

export const post = job({
  docs: "Пишет каждому согласующему, сколько заявок ждёт его решения",
  type: "action",
  calls: [internal.digest.waiting],
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const found = await ctx.runQuery(internal.digest.waiting, {});
    if (found.isErr()) return err(found.error);
    const messages = found.value.map(({ userId, count }) => ({ userId, content: `Заявок ждёт вашего решения: ${count}` }));
    return ctx.job.next("portion", { messages, attempt: 1 });
  },
  steps: {
    portion: {
      docs: "Отправляет одну порцию сводок",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { messages: v.array(v.object({ userId: v.string(), content: v.string() })), attempt: v.number() },
      handler: async (ctx, { messages, attempt }) => {
        for (const [i, { userId, content }] of messages.slice(0, PORTION).entries()) {
          const sent = await ctx.pachca.bot.messages.createMessage({
            body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Открыть заявки", url: `${ctx.app.url}/requests?whose=approve` }]] } },
          });
          if (sent.isOk()) continue;
          const e = sent.error;
          if (!(e instanceof PachcaError)) return err(e);
          if (e.status !== 429) continue; // одному написать не удалось, остальные сводку получат
          // Слишком часто: остаток отправим через минуту, не больше пяти попыток
          return attempt < 5 ? ctx.job.next("portion", { messages: messages.slice(i), attempt: attempt + 1 }, { delay: PAUSE_MS }) : ok(null);
        }
        const rest = messages.slice(PORTION);
        return rest.length ? ctx.job.next("portion", { messages: rest, attempt }) : ok(null);
      },
    },
  },
});

export const waiting = query({
  docs: "Сколько заявок ждёт решения у каждого согласующего",
  db: { read: ["approvals"] },
  args: {},
  handler: async (ctx) => {
    const counts = new Map<string, number>();
    for (const step of await ctx.db.query("approvals").withIndex("by_state", (q) => q.eq("state", "waiting")).take(1000).unwrapOr([])) {
      counts.set(step.userId, (counts.get(step.userId) ?? 0) + 1);
    }
    return ok([...counts].map(([userId, count]) => ({ userId, count })));
  },
});
