import { ok, err, audience, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query } from "../_generated/server";

export const analysts = audience({ name: "Аналитики", docs: "Видят продажи отдела" });

export const month = query({
  docs: "Продажи отдела за месяц",
  callers: { ui: true, api: true },
  audiences: [analysts],
  db: { read: ["sales"] },
  args: { month: v.string().describe("Месяц, ГГГГ-ММ") },
  returns: v.object({ deals: v.number(), total: v.number() }),
  handler: async (ctx, args) => {
    const days = await ctx.db.query("sales").withIndex("by_month", (q) => q.eq("month", args.month)).take(31).unwrapOr([]);
    return ok({ deals: days.reduce((sum, d) => sum + d.deals, 0), total: days.reduce((sum, d) => sum + d.total, 0) });
  },
});

export const refresh = job({
  docs: "Загружает продажи за день. За уже загруженный день ничего не делает",
  callers: { api: true },
  type: "action",
  fetch: ["sales.example.com"],
  calls: [internal.sales.loaded],
  args: { day: v.string().describe("День, ГГГГ-ММ-ДД") },
  returns: v.object({ deals: v.number() }),
  handler: async (ctx, { day }) => {
    const runQueryResult = await ctx.runQuery(internal.sales.loaded, { day });
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    if (runQueryResult.value) return ok({ deals: 0 });
    const resResult = await ctx.fetch(`https://sales.example.com/deals?day=${day}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "sales_failed", message: "Учёт продаж не ответил" });
    const deals = (await res.json()) as { amount: number }[];
    return ctx.job.next("save", { day, deals: deals.length, total: deals.reduce((sum, d) => sum + d.amount, 0) });
  },
  steps: {
    save: {
      docs: "Записывает продажи за день, если их ещё нет",
      type: "mutation",
      db: { write: ["sales"] },
      args: { day: v.string(), deals: v.number(), total: v.number() },
      handler: async (ctx, args) => {
        const old = await ctx.db.query("sales").withIndex("by_day", (q) => q.eq("day", args.day)).first().unwrapOr(null);
        if (old) return ok({ deals: 0 });
        const insertResult = await ctx.db.insert("sales", { ...args, month: args.day.slice(0, 7) });
        if (insertResult.isErr()) return err(insertResult.error);
        return ok({ deals: args.deals });
      },
    },
  },
});

export const loaded = query({
  docs: "Загружен ли день",
  db: { read: ["sales"] },
  args: { day: v.string() },
  handler: async (ctx, { day }) => ok((await ctx.db.query("sales").withIndex("by_day", (q) => q.eq("day", day)).first().unwrapOr(null)) !== null),
});
