import { err, ok, v } from "@pachca/app-sdk/server";
import { reportsApp } from "../apps";
import { job } from "../_generated/server";

const previousMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

/** Загрузку в «Отчётах» просит бот, а продажи читает сотрудник со своими правами. */
export const refresh = job({
  docs: "Собирает отчёт для планёрки: продажи за месяц рядом с прошлым",
  type: "action",
  callers: { ui: true },
  apps: { bot: [reportsApp.sales.refresh] },
  args: { day: v.string() },
  returns: v.object({ total: v.number(), previous: v.number() }),
  handler: (ctx, { day }) => ctx.job.next("compare", { day, loaded: ctx.job.call(ctx.apps(reportsApp).bot.sales.refresh, { day }) }),
  steps: {
    compare: {
      docs: "Когда день загружен, читает продажи за оба месяца",
      type: "action",
      apps: { user: [reportsApp.sales.month] },
      args: { day: v.string(), loaded: v.result(reportsApp.sales.refresh.returns) },
      handler: async (ctx, { day, loaded }) => {
        if (loaded.isErr()) return err(loaded.error);
        const month = day.slice(0, 7);
        const [current, previous] = await Promise.all([
          ctx.apps(reportsApp).user.sales.month({ month }),
          ctx.apps(reportsApp).user.sales.month({ month: previousMonth(day) }),
        ]);
        if (current.isErr()) return err(current.error);
        if (previous.isErr()) return err(previous.error);
        return ctx.job.next("save", { month, total: current.value.total, previous: previous.value.total });
      },
    },
    save: {
      docs: "Сохраняет отчёт за сотрудником, прежний за этот месяц заменяет",
      type: "mutation",
      db: { write: ["reports"] },
      args: { month: v.string(), total: v.number(), previous: v.number() },
      handler: async (ctx, { month, total, previous }) => {
        if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
        const owner = ctx.actor.id;
        const old = await ctx.db.query("reports").withIndex("by_owner", (q) => q.eq("owner", owner).eq("month", month)).first();
        if (old.isErr()) return err(old.error);
        const saved = old.value ? await ctx.db.patch("reports", old.value._id, { total, previous }) : await ctx.db.insert("reports", { month, total, previous, owner });
        if (saved.isErr()) return err(saved.error);
        return ok({ total, previous });
      },
    },
  },
});
