import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const mine = query({
  docs: "Разборы договоров сотрудника, до 50, с состоянием их заданий",
  callers: { ui: true },
  db: { read: ["reports", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) return [];
    const owner = ctx.actor.id;
    const reports = await ctx.db
      .query("reports")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(50);
    return Promise.all(
      reports.map(async (report) => {
        const job = report.job ? await ctx.db.get("_scheduled", report.job) : null;
        return { ...report, state: job?.state, code: job?.errorCode, error: job?.error };
      })
    );
  },
});

export const start = mutation({
  docs: "Начинает разбор договора или продолжает прерванный. Пока разбор идёт, второй не начнётся",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["reports"] },
  calls: ["reports.build"],
  args: { contract: v.string() },
  handler: async (ctx, { contract }): Promise<Id<"reports">> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const owner = ctx.actor.id;
    // Ищем только среди своих: чужой разбор отсюда не запустить и не увидеть
    const report = await ctx.db
      .query("reports")
      .withIndex("by_owner", (q) => q.eq("owner", owner).eq("contract", contract))
      .first();
    if (report?.text) return report._id;
    const last = report?.job ? await ctx.db.get("_scheduled", report.job) : null;
    if (last?.state === "pending" || last?.state === "running") {
      throw new AppError("Этот договор уже разбирается", { code: "busy", status: 409 });
    }
    const id = report?._id ?? (await ctx.db.insert("reports", { owner, contract }));
    const job = await ctx.scheduler.runAfter(0, internal.reports.build, { id });
    await ctx.db.patch("reports", id, { job, stop: null });
    return id;
  },
});

export const stop = mutation({
  docs: "Останавливает свой разбор: ожидающий отменяет, а идущий закончится на ближайшем шаге",
  callers: { ui: true },
  db: { write: ["reports"] },
  calls: ["reports.build"], // отменяет только задание функции из calls
  args: { id: v.id("reports") },
  handler: async (ctx, { id }): Promise<void> => {
    const report = await ctx.db.get("reports", id);
    if (!report || report.owner !== ctx.actor?.id) {
      throw new AppError("Разбора нет", { code: "not_found", status: 404 });
    }
    if (report.job) await ctx.scheduler.cancel(report.job);
    await ctx.db.patch("reports", id, { stop: true });
  },
});

export const build = internalAction({
  docs: "Отправляет договор в сервис разбора и ждёт готовый текст",
  timeout: 600,
  fetch: [exampleApi],
  calls: ["reports.find", "reports.save"],
  args: { id: v.id("reports") },
  handler: async (ctx, { id }): Promise<void> => {
    let report = await ctx.runQuery(internal.reports.find, { id });
    if (!report) return;
    let external = report.external;
    if (!external) {
      const res = await ctx.fetch("https://api.example.com/analyses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // по этому ключу сервис узнаёт повтор и не начинает второй разбор
          "Idempotency-Key": `${ctx.app.id}-report-${id}`,
        },
        body: JSON.stringify({ contract: report.contract }),
      });
      if (!res.ok) throw new AppError("Сервис не принял договор", { code: "rejected" });
      external = ((await res.json()) as { id: string }).id;
      // шаг сделан: после сбоя его не повторят
      await ctx.runMutation(internal.reports.save, { id, external });
    }
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      report = await ctx.runQuery(internal.reports.find, { id });
      if (!report || report.stop) return; // сотрудник нажал «Остановить»
      const res = await ctx.fetch(`https://api.example.com/analyses/${external}`);
      if (res.status === 429 || res.status >= 500) continue; // сервис занят, спросим ещё раз
      if (res.status === 404) {
        await ctx.runMutation(internal.reports.save, { id, external: null }); // новый запуск отправит договор заново
        throw new AppError("Сервис потерял разбор. Продолжите, и договор уйдёт заново", { code: "lost" });
      }
      if (!res.ok) throw new AppError("Сервис не отдаёт разбор. Проверьте ключ доступа к нему", { code: "refused" });
      const { text } = (await res.json()) as { text?: string };
      if (!text) continue; // разбор ещё идёт
      await ctx.runMutation(internal.reports.save, { id, text });
      return;
    }
  },
});

export const find = internalQuery({
  docs: "Разбор по номеру",
  db: { read: ["reports"] },
  args: { id: v.id("reports") },
  handler: (ctx, { id }) => ctx.db.get("reports", id),
});

export const save = internalMutation({
  docs: "Отмечает сделанный шаг разбора, если запись ещё не удалили",
  db: { write: ["reports"] },
  args: { id: v.id("reports"), external: v.optional(v.union(v.string(), v.null())), text: v.optional(v.string()) },
  handler: async (ctx, { id, external, text }) => {
    if (await ctx.db.get("reports", id)) await ctx.db.patch("reports", id, { external, text });
  },
});
