import { AppError, v } from "@pachca/app-sdk/server";
import { query } from "../_generated/server";

export const schedules = query({
  docs: "Расписания приложения: следующий запуск, последний запуск и последняя ошибка. Видит администратор",
  callers: { api: true },
  db: { read: ["_schedules", "_scheduled"] },
  args: {},
  returns: v.array(
    v.object({
      name: v.string(),
      state: v.string(),
      pauseReason: v.optional(v.string()),
      nextRunAt: v.optional(v.string()),
      lastRunAt: v.optional(v.string()),
      lastState: v.optional(v.string()),
      lastError: v.optional(v.string()),
    })
  ),
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Состояние расписаний видит администратор", { code: "forbidden", status: 403 });
    }
    const time = (at?: number) => (at ? new Date(at).toISOString() : undefined);
    const rows = await ctx.db.query("_schedules").take(50);
    return Promise.all(
      rows.map(async ({ _id, name, state, pauseReason, nextRunAt }) => {
        const runs = await ctx.db
          .query("_scheduled")
          .withIndex("by_schedule", (q) => q.eq("schedule", _id))
          .order("desc")
          .take(20);
        const last = runs.find((run) => run.startedAt); // пропущенные и ждущие запуски не начинались
        const failed = runs.find((run) => run.state === "failed");
        return {
          name,
          state,
          pauseReason,
          nextRunAt: time(nextRunAt),
          lastRunAt: time(last?.startedAt),
          lastState: last?.state,
          lastError: failed && `${time(failed.finishedAt)} ${failed.errorCode}: ${failed.error}`,
        };
      })
    );
  },
});
