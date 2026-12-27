import type { Doc, Id } from "@pachca/app-sdk/server";
import { internal } from "../../_generated/api";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";
import { LIMITS } from "../../shared/requests";

type Step = Doc<typeof schema, "approvals">;
type Writer = Ctx<{ db: { write: ["requests", "approvals"] }; schedules: { bot: [typeof internal.notify.ask, typeof internal.notify.close, typeof internal.notify.result] } }>;

/** Маршрут заявки: строки согласующих по порядку. Замена согласующего добавляет строку, поэтому запас. */
export const stepsOf = (ctx: Ctx<{ db: { read: ["approvals"] } }>, request: Id<"requests">) =>
  ctx.db.query("approvals").withIndex("by_request", (q) => q.eq("request", request)).take(LIMITS.approvers * 4);

/** Согласующий получает заявку: с этой минуты она ждёт его решения, бот пишет ему той же транзакцией. */
async function ask(ctx: Writer, id: Id<"approvals">): Promise<void> {
  await ctx.db.patch("approvals", id, { state: "waiting", askedAt: Date.now() });
  await ctx.schedules.create({ name: "Написать согласующему", as: "bot", handler: internal.notify.ask, args: { id }, delay: 0 });
}

/** Новая заявка: «по очереди» ждёт первого, остальные порядки ждут всех сразу. */
export async function start(ctx: Writer, request: Id<"requests">, userIds: string[], mode: string): Promise<void> {
  for (const [order, userId] of userIds.entries()) {
    const id = await ctx.db.insert("approvals", { request, userId, order, state: "queued" });
    if (mode !== "chain" || order === 0) await ask(ctx, id);
  }
}

/** Заявка закрыта: тем, чьё решение не понадобилось, бот уберёт кнопки, автор узнает итог. */
export async function finish(ctx: Writer, request: Id<"requests">, status: "approved" | "rejected" | "canceled", steps: Step[]): Promise<void> {
  await ctx.db.patch("requests", request, { status, closedAt: Date.now() });
  for (const step of steps) {
    if (step.state !== "waiting" && step.state !== "queued") continue;
    await ctx.db.patch("approvals", step._id, { state: "skipped" });
    if (step.state === "waiting") await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: step._id }, delay: 0 });
  }
  if (status !== "canceled") await ctx.schedules.create({ name: "Сообщить автору итог", as: "bot", handler: internal.notify.result, args: { id: request }, delay: 0 });
}

export type Outcome = "done" | "foreign" | "closed";

/** Решение согласующего. Один путь для виджета в сообщении и экрана приложения. */
export async function settle(ctx: Writer, requestId: Id<"requests">, userId: string, approve: boolean, comment?: string): Promise<Outcome> {
  const request = await ctx.db.get("requests", requestId);
  const steps = request ? await stepsOf(ctx, requestId) : [];
  if (!request || !steps.some((s) => s.userId === userId)) return "foreign";
  const mine = steps.find((s) => s.userId === userId && s.state === "waiting");
  if (request.status !== "pending" || !mine) return "closed";

  await ctx.db.patch("approvals", mine._id, { state: approve ? "approved" : "rejected", comment: comment?.trim() || undefined, decidedAt: Date.now() });
  await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: mine._id }, delay: 0 });

  const rest = steps.filter((s) => s._id !== mine._id);
  const next = rest.find((s) => s.state === "queued");
  if (!approve) await finish(ctx, requestId, "rejected", rest);
  else if (request.mode === "any") await finish(ctx, requestId, "approved", rest);
  else if (rest.some((s) => s.state === "waiting")) return "done"; // «все сразу»: ждём остальных
  else if (next) await ask(ctx, next._id);
  else await finish(ctx, requestId, "approved", rest);
  return "done";
}

/** Вместо одного согласующего другой: прежняя строка остаётся в истории, новая встаёт на её место в очереди. */
export async function replace(ctx: Writer, step: Step, userId: string): Promise<void> {
  await ctx.db.patch("approvals", step._id, { state: "replaced" });
  if (step.state === "waiting") await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: step._id }, delay: 0 });
  const id = await ctx.db.insert("approvals", { request: step.request, userId, order: step.order, state: "queued" });
  if (step.state === "waiting") await ask(ctx, id);
}
