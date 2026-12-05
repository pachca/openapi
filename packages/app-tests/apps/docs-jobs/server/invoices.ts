import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const list = query({
  docs: "Последние 100 счетов, новые сверху. Видит администратор, остальным пустой список",
  callers: { iframe: true },
  db: { read: ["invoices"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") return [];
    return ctx.db.query("invoices").order("desc").take(100);
  },
});

export const pay = mutation({
  docs: "Ставит оплату счёта в очередь и возвращает номер задания. Оплачивает администратор",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  db: { read: ["invoices"] },
  calls: ["invoices.charge"],
  args: { invoice: v.id("invoices") },
  handler: async (ctx, args): Promise<Id<"_scheduled">> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Оплачивать счета может администратор", { code: "forbidden", status: 403 });
    }
    const invoice = await ctx.db.get("invoices", args.invoice);
    if (!invoice) throw new AppError("Счёта нет", { code: "not_found", status: 404 });
    if (invoice.paid) throw new AppError("Счёт уже оплачен", { code: "paid", status: 409 });
    return ctx.scheduler.runAfter(0, internal.invoices.charge, { invoice: args.invoice });
  },
});

export const charge = internalAction({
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

export const find = internalQuery({
  docs: "Счёт по номеру",
  db: { read: ["invoices"] },
  args: { id: v.id("invoices") },
  handler: (ctx, args) => ctx.db.get("invoices", args.id),
});

export const markPaid = internalMutation({
  docs: "Отмечает счёт оплаченным",
  db: { write: ["invoices"] },
  args: { id: v.id("invoices") },
  handler: async (ctx, args) => {
    await ctx.db.patch("invoices", args.id, { paid: true });
  },
});
