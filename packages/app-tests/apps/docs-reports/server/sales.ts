import { AppError, audience, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, job, query } from "../_generated/server";

export const analysts = audience({ name: "Аналитики", docs: "Видят продажи отдела" });

export const month = query({
  docs: "Продажи отдела за месяц",
  callers: { ui: true, api: true },
  audiences: [analysts],
  db: { read: ["sales"] },
  args: { month: v.string().describe("Месяц, ГГГГ-ММ") },
  returns: v.object({ deals: v.number(), total: v.number() }),
  handler: async (ctx, args) => {
    const days = await ctx.db.query("sales").withIndex("by_month", (q) => q.eq("month", args.month)).take(31);
    return { deals: days.reduce((sum, d) => sum + d.deals, 0), total: days.reduce((sum, d) => sum + d.total, 0) };
  },
});

export const refresh = job({
  docs: "Загружает продажи за день. За уже загруженный день ничего не делает",
  callers: { api: true },
  fetch: ["sales.example.com"],
  calls: ["sales.loaded", "sales.save"],
  args: { day: v.string().describe("День, ГГГГ-ММ-ДД") },
  returns: v.object({ deals: v.number() }),
  handler: async (ctx, { day }): Promise<{ deals: number }> => {
    // «Не больше раза в день» обеспечивает своя запись. Ключ повтора вызывающего действует только 10 минут
    if (await ctx.runQuery(internal.sales.loaded, { day })) return { deals: 0 };
    const res = await ctx.fetch(`https://sales.example.com/deals?day=${day}`);
    if (!res.ok) throw new AppError("Учёт продаж не ответил", { code: "sales_failed" });
    const deals = (await res.json()) as { amount: number }[];
    const total = deals.reduce((sum, d) => sum + d.amount, 0);
    await ctx.runMutation(internal.sales.save, { day, deals: deals.length, total });
    return { deals: deals.length };
  },
});

export const loaded = internalQuery({
  docs: "Загружен ли день",
  db: { read: ["sales"] },
  args: { day: v.string() },
  handler: async (ctx, { day }) => (await ctx.db.query("sales").withIndex("by_day", (q) => q.eq("day", day)).first()) !== null,
});

export const save = internalMutation({
  docs: "Записывает продажи за день, если их ещё нет",
  db: { write: ["sales"] },
  args: { day: v.string(), deals: v.number(), total: v.number() },
  handler: async (ctx, args) => {
    const old = await ctx.db.query("sales").withIndex("by_day", (q) => q.eq("day", args.day)).first();
    if (!old) await ctx.db.insert("sales", { ...args, month: args.day.slice(0, 7) });
  },
});
