import { cron, PachcaError } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";
import { OFFSET_HOURS } from "../shared/dates";

const HOUR_OF_DIGEST = 10;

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
  pachca: { bot: ["messages:create"] },
  calls: [internal.digest.waiting],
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
