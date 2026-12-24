import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { reportsApp } from "../_generated/apps";
import { job, mutation } from "../_generated/server";

export const start = mutation({
  docs: "Просит загрузить продажи за день",
  callers: { ui: true },
  scheduler: { bot: ["loads.refresh"] },
  args: { day: v.string() },
  handler: async (ctx, { day }): Promise<string> => ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.loads.refresh, args: { day } }),
});

export const refresh = job({
  docs: "Просит «Отчёты» загрузить продажи за день",
  apps: { reports: { bot: ["sales.refresh"] } },
  args: { day: v.string() },
  handler: async (ctx, { day }): Promise<void> => {
    // sales.refresh это задание: вызов возвращает его номер, а не результат
    await ctx.apps(reportsApp).bot.sales.refresh({ day }, { idempotencyKey: `refresh-${day}` });
  },
});
