import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const list = query({
  docs: "Последние 100 счетов, новые сверху. Видит администратор, остальным пустой список",
  callers: { ui: true },
  db: { read: ["invoices"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") return [];
    return ctx.db.query("invoices").order("desc").take(100);
  },
});

export const pay = mutation({
  docs: "Ставит оплату счёта в очередь и возвращает номер задания. Оплачивает администратор",
  callers: { ui: true },
  db: { read: ["invoices"] },
  scheduler: { bot: ["invoices.charge"] },
  args: { invoice: v.id("invoices") },
  handler: async (ctx, args): Promise<string> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Оплачивать счета может администратор", { code: "forbidden", status: 403 });
    }
    const invoice = await ctx.db.get("invoices", args.invoice);
    if (!invoice) throw new AppError("Счёта нет", { code: "not_found", status: 404 });
    if (invoice.paid) throw new AppError("Счёт уже оплачен", { code: "paid", status: 409 });
    return ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.invoices.charge, args: { invoice: args.invoice } });
  },
});

export const charge = job({
  docs: "Оплачивает счёт в платёжном сервисе ровно один раз и отмечает его оплаченным",
  fetch: [exampleApi],
  calls: ["invoices.find", "invoices.markPaid"],
  args: { invoice: v.id("invoices") },
  handler: async (ctx, args): Promise<void> => {
    const invoice = await ctx.runQuery(internal.invoices.find, { id: args.invoice });
    if (!invoice || invoice.paid) return;
    const res = await ctx.fetch("https://api.example.com/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // по этому ключу сервис узнаёт повтор и не платит дважды
        "Idempotency-Key": `${ctx.app.id}-invoice-${invoice._id}`,
      },
      body: JSON.stringify({ sum: invoice.sum }),
    });
    if (!res.ok) throw new AppError("Платёж не прошёл", { code: "payment_rejected" });
    await ctx.runMutation(internal.invoices.markPaid, { id: args.invoice });
  },
});

export const find = query({
  docs: "Счёт по номеру",
  db: { read: ["invoices"] },
  args: { id: v.id("invoices") },
  handler: (ctx, args) => ctx.db.get("invoices", args.id),
});

export const markPaid = mutation({
  docs: "Отмечает счёт оплаченным",
  db: { write: ["invoices"] },
  args: { id: v.id("invoices") },
  handler: async (ctx, args) => {
    await ctx.db.patch("invoices", args.id, { paid: true });
  },
});

export const run = query({
  docs: "Возвращает номер запуска для просмотра статуса",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: { schedule: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", args.schedule)).first();
    if (row?.fn !== "invoices.charge") return null;
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") return null;
    return row._id;
  },
});
