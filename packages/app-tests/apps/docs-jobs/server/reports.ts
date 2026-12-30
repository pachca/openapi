import { err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const build = job({
  docs: "Собирает отчёт об оплатах за месяц и сохраняет его. Собирает администратор",
  type: "mutation",
  callers: { ui: true },
  calls: [internal.reports.collect],
  args: { month: v.string() },
  returns: v.id("reports"),
  handler: (ctx, { month }) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Отчёт собирает администратор" });
    }
    // Итог collect придёт шагу save в поле total
    return ctx.job.next("save", { month, total: ctx.job.call(internal.reports.collect, { month }) });
  },
  steps: {
    save: {
      docs: "Сохраняет отчёт",
      type: "mutation",
      db: { write: ["reports"] },
      args: { month: v.string(), total: v.result(v.number()) },
      handler: async (ctx, { month, total }) => {
        if (total.isErr()) return err(total.error);
        return ctx.db.insert("reports", { month, total: total.value });
      },
    },
  },
});

export const collect = job({
  docs: "Заказывает сумму оплат за месяц у платёжного сервиса и ждёт, пока он её посчитает",
  type: "action",
  fetch: [exampleApi],
  args: { month: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const resResult = await ctx.fetch("https://api.example.com/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "report_rejected", message: "Сервис не принял запрос отчёта" });
    const { id } = (await res.json()) as { id: string };
    return ctx.job.next("poll", { id }, { delay: 10_000 });
  },
  steps: {
    poll: {
      docs: "Проверяет, готов ли отчёт. Если нет, проверяет снова через десять секунд",
      type: "action",
      fetch: [exampleApi],
      args: { id: v.string() },
      handler: async (ctx, { id }) => {
        const resResult = await ctx.fetch(`https://api.example.com/reports/${encodeURIComponent(id)}`);
        if (resResult.isErr()) return err(resResult.error);
        const res = resResult.value;
        if (!res.ok) return err({ code: "report_failed", message: "Сервис не отдал отчёт" });
        const report = (await res.json()) as { ready: boolean; total: number };
        return report.ready ? ok(report.total) : ctx.job.next("poll", { id }, { delay: 10_000 });
      },
    },
  },
});
