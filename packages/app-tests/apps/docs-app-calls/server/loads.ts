import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { reportsApp } from "../apps";
import { job, mutation } from "../_generated/server";

/** Повторять можно без опаски: за загруженный день «Отчёты» ничего не делают, а после отказа попробуют ещё раз. */
export const start = mutation({
  docs: "Просит загрузить продажи за день",
  callers: { ui: true },
  schedules: { bot: [internal.loads.refresh] },
  args: { day: v.string() },
  handler: async (ctx, { day }) =>
    ctx.schedules.create({ name: `Продажи за ${day}`, as: "bot", handler: internal.loads.refresh, args: { day }, delay: 0 }),
});

export const refresh = job({
  docs: "Просит «Отчёты» загрузить продажи за день и ждёт итог",
  type: "action",
  apps: { bot: [reportsApp.sales.refresh] },
  args: { day: v.string() },
  returns: reportsApp.sales.refresh.returns,
  // sales.refresh тоже задание: его итог станет итогом этого
  handler: async (ctx, { day }) => ctx.job.call(ctx.apps(reportsApp).bot.sales.refresh, { day }),
});
