import { AppError, v, type Actor } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

function checkAdmin(actor: Actor | null) {
  if (actor?.role !== "owner" && actor?.role !== "admin") {
    throw new AppError("Очередь видит администратор", { code: "forbidden", status: 403 });
  }
}

export const list = query({
  docs: "Задания планировщика в нужном состоянии, до 50. Видит администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: { state: v.string() },
  handler: async (ctx, args) => {
    checkAdmin(ctx.actor);
    const rows = await ctx.db
      .query("_scheduled")
      .withIndex("by_state", (q) => q.eq("state", args.state))
      .order(args.state === "pending" ? "asc" : "desc") // сначала ближайшие, у остальных последние
      .take(50);
    return rows.map(({ _id, fn, runAt, finishedAt, errorCode, error }) => ({ _id, fn, runAt, finishedAt, errorCode, error }));
  },
});

export const cancel = mutation({
  docs: "Отменяет задание планировщика, которое ещё не началось. Отменяет администратор",
  callers: { ui: true },
  // Отменяет задания только этих функций: задание другой функции платформа не отменит
  calls: ["digest.tick", "digest.post", "invoices.charge", "reminders.deliver", "reports.build"],
  args: { id: v.id("_scheduled") },
  handler: (ctx, args) => {
    checkAdmin(ctx.actor);
    return ctx.scheduler.cancel(args.id);
  },
});
