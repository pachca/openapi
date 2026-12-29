import { err, ok, v, type Actor } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

function checkAdmin(actor: Actor | null) {
  if (actor?.role !== "owner" && actor?.role !== "admin") {
    return err({ code: "forbidden", status: 403, message: "Очередь видит администратор" });
  }
  return ok();
}

export const list = query({
  docs: "Задания планировщика в нужном состоянии, до 50. Своё личное отмечено. Видит администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: { state: v.string() },
  handler: async (ctx, args) => {
    const checkAdminResult = checkAdmin(ctx.actor);
    if (checkAdminResult.isErr()) return err(checkAdminResult.error);
    const rows = await ctx.db
      .query("_scheduled")
      .withIndex("by_state", (q) => q.eq("state", args.state))
      .order(args.state === "pending" ? "asc" : "desc") // сначала ближайшие, у остальных последние
      .take(50).unwrapOr([]);
    return ok(rows.map(({ _id, scheduleId, fn, runAt, finishedAt, errorCode, error, as, initiatorId }) => ({
      _id, scheduleId, fn, runAt, finishedAt, errorCode, error,
      mine: as === "user" && initiatorId === ctx.actor?.id, // отменить из приложения можно только своё личное
    })));
  },
});

export const load = query({
  docs: "Сколько писем отправляется сейчас, сколько ждёт места в очереди и сколько ждёт своего времени. Без чужих данных",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const inState = (state: string) => ctx.db.query("_scheduled").withIndex("by_state", (q) => q.eq("state", state)).collect().unwrapOr([]);
    const mail = [...(await inState("running")), ...(await inState("pending"))].filter((run) => run.fn === "mail.send");
    const working = mail.filter((run) => run.phase === "running").length;
    const queued = mail.filter((run) => run.phase === "ready").length;
    return ok({ working, queued, later: mail.length - working - queued });
  },
});

export const cancel = mutation({
  docs: "Отменяет своё личное расписание: ожидающий запуск снимается, новых не будет",
  callers: { ui: true },
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const cancelResult = await ctx.schedules.cancel(args.id);
    if (cancelResult.isErr()) return err(cancelResult.error);
    if (!cancelResult.value) return err({ code: "not_yours", status: 404, message: "Расписание бота или коллеги останавливают в настройках приложения" });
    return ok();
  },
});
