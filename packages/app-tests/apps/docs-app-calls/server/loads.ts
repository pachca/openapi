import { v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { reports } from "../_generated/apps";
import { internalAction, mutation } from "../_generated/server";

export const start = mutation({
  docs: "Просит загрузить продажи за день",
  callers: { ui: true },
  calls: ["loads.refresh"],
  args: { day: v.string() },
  handler: async (ctx, { day }): Promise<Id<"_scheduled">> => ctx.scheduler.runAfter(0, internal.loads.refresh, { day }),
});

export const refresh = internalAction({
  docs: "Просит «Отчёты» загрузить продажи за день",
  apps: { reports: { bot: ["sales.refresh"] } },
  args: { day: v.string() },
  handler: async (ctx, { day }): Promise<void> => {
    // sales.refresh это задание: вызов возвращает его номер, а не результат
    await ctx.apps(reports).bot.sales.refresh({ day }, { idempotencyKey: `refresh-${day}` });
  },
});
