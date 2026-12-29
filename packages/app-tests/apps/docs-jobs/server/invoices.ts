import { ok, err, v } from "@pachca/app-sdk/server";
import { job, query } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const list = query({
  docs: "Последние 100 счетов, новые сверху. Видит администратор, остальным пустой список",
  callers: { ui: true },
  db: { read: ["invoices"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") return ok([]);
    return ctx.db.query("invoices").order("desc").take(100);
  },
});

export const pay = job({
  docs: "Оплачивает счёт в платёжном сервисе ровно один раз и отмечает его оплаченным. Оплачивает администратор",
  type: "mutation",
  callers: { ui: true },
  db: { read: ["invoices"] },
  args: { invoice: v.id("invoices") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Оплачивать счета может администратор" });
    }
    const invoice = await ctx.db.get("invoices", args.invoice).unwrapOr(null);
    if (!invoice) return err({ code: "not_found", status: 404, message: "Счёта нет" });
    if (invoice.paid) return err({ code: "paid", status: 409, message: "Счёт уже оплачен" });
    return ctx.job.next("charge", { invoice: args.invoice, sum: invoice.sum });
  },
  steps: {
    charge: {
      docs: "Отправляет платёж в сервис",
      type: "action",
      fetch: [exampleApi],
      args: { invoice: v.id("invoices"), sum: v.number() },
      handler: async (ctx, args) => {
        const resResult = await ctx.fetch("https://api.example.com/payments", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // по этому ключу сервис узнаёт повтор и не платит дважды
            "Idempotency-Key": `${ctx.app.id}-invoice-${args.invoice}`,
          },
          body: JSON.stringify({ sum: args.sum }),
        });
        if (resResult.isErr()) return err(resResult.error);
        const res = resResult.value;
        if (!res.ok) return err({ code: "payment_rejected", message: "Платёж не прошёл" });
        return ctx.job.next("save", { invoice: args.invoice });
      },
    },
    save: {
      docs: "Отмечает счёт оплаченным",
      type: "mutation",
      db: { write: ["invoices"] },
      args: { invoice: v.id("invoices") },
      handler: async (ctx, args) => {
        const patchResult = await ctx.db.patch("invoices", args.invoice, { paid: true });
        if (patchResult.isErr()) return err(patchResult.error);
        return ok(null);
      },
    },
  },
});
