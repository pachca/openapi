import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import type { Doc, Id } from "@pachca/app-sdk/server";
import { internal } from "../../_generated/api";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";
import { LIMITS } from "../../shared/requests";

type Step = Doc<typeof schema, "approvals">;
type Writer = Ctx<{ db: { write: ["requests", "approvals"] }; schedules: { bot: [typeof internal.notify.ask, typeof internal.notify.close, typeof internal.notify.result] } }>;

/** Маршрут заявки: строки согласующих по порядку. Замена согласующего добавляет строку, поэтому запас. */
export const stepsOf = (ctx: Ctx<{ db: { read: ["approvals"] } }>, request: Id<"requests">) =>
  ctx.db.query("approvals").withIndex("by_request", (q) => q.eq("request", request)).take(LIMITS.approvers * 4).unwrapOr([]);

/** Согласующий получает заявку: с этой минуты она ждёт его решения, бот пишет ему той же транзакцией. */
async function ask(ctx: Writer, id: Id<"approvals">): Promise<Result<null, AppFailure>> {
  const patchResult = await ctx.db.patch("approvals", id, { state: "waiting", askedAt: Date.now() });
  if (patchResult.isErr()) return err(patchResult.error);
  const createResult = await ctx.schedules.create({ name: "Написать согласующему", as: "bot", handler: internal.notify.ask, args: { id }, delay: 0 });
  if (createResult.isErr()) return err(createResult.error);
  return ok();
}

/** Новая заявка: «по очереди» ждёт первого, остальные порядки ждут всех сразу. */
export async function start(ctx: Writer, request: Id<"requests">, userIds: string[], mode: string): Promise<Result<null, AppFailure>> {
  for (const [order, userId] of userIds.entries()) {
    const idResult = await ctx.db.insert("approvals", { request, userId, order, state: "queued" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    if (mode !== "chain" || order === 0) {
      const askResult = await ask(ctx, id);
      if (askResult.isErr()) return err(askResult.error);
    }
  }
  return ok();
}

/** Заявка закрыта: тем, чьё решение не понадобилось, бот уберёт кнопки, автор узнает итог. */
export async function finish(ctx: Writer, request: Id<"requests">, status: "approved" | "rejected" | "canceled", steps: Step[]): Promise<Result<null, AppFailure>> {
  const patchResult = await ctx.db.patch("requests", request, { status, closedAt: Date.now() });
  if (patchResult.isErr()) return err(patchResult.error);
  for (const step of steps) {
    if (step.state !== "waiting" && step.state !== "queued") continue;
    const patchResult2 = await ctx.db.patch("approvals", step._id, { state: "skipped" });
    if (patchResult2.isErr()) return err(patchResult2.error);
    if (step.state === "waiting") {
      const createResult = await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: step._id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
  }
  if (status !== "canceled") {
    const createResult2 = await ctx.schedules.create({ name: "Сообщить автору итог", as: "bot", handler: internal.notify.result, args: { id: request }, delay: 0 });
    if (createResult2.isErr()) return err(createResult2.error);
  }
  return ok();
}

export type Outcome = "done" | "foreign" | "closed";

/** Решение согласующего. Один путь для виджета в сообщении и экрана приложения. */
export async function settle(ctx: Writer, requestId: Id<"requests">, userId: string, approve: boolean, comment?: string): Promise<Result<Outcome, AppFailure>> {
  const request = await ctx.db.get("requests", requestId).unwrapOr(null);
  const steps = request ? await stepsOf(ctx, requestId) : [];
  if (!request || !steps.some((s) => s.userId === userId)) return ok("foreign");
  const mine = steps.find((s) => s.userId === userId && s.state === "waiting");
  if (request.status !== "pending" || !mine) return ok("closed");

  const patchResult = await ctx.db.patch("approvals", mine._id, { state: approve ? "approved" : "rejected", comment: comment?.trim() || undefined, decidedAt: Date.now() });
  if (patchResult.isErr()) return err(patchResult.error);
  const createResult = await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: mine._id }, delay: 0 });
  if (createResult.isErr()) return err(createResult.error);

  const rest = steps.filter((s) => s._id !== mine._id);
  const next = rest.find((s) => s.state === "queued");
  if (!approve) {
    const finishResult = await finish(ctx, requestId, "rejected", rest);
    if (finishResult.isErr()) return err(finishResult.error);
  } else if (request.mode === "any") {
    const finishResult2 = await finish(ctx, requestId, "approved", rest);
    if (finishResult2.isErr()) return err(finishResult2.error);
  } else if (rest.some((s) => s.state === "waiting")) return ok("done"); // «все сразу»: ждём остальных
  else if (next) {
    const askResult = await ask(ctx, next._id);
    if (askResult.isErr()) return err(askResult.error);
  } else {
    const finishResult3 = await finish(ctx, requestId, "approved", rest);
    if (finishResult3.isErr()) return err(finishResult3.error);
  }
  return ok("done");
}

/** Вместо одного согласующего другой: прежняя строка остаётся в истории, новая встаёт на её место в очереди. */
export async function replace(ctx: Writer, step: Step, userId: string): Promise<Result<null, AppFailure>> {
  const patchResult = await ctx.db.patch("approvals", step._id, { state: "replaced" });
  if (patchResult.isErr()) return err(patchResult.error);
  if (step.state === "waiting") {
    const createResult = await ctx.schedules.create({ name: "Обновить сообщение согласующему", as: "bot", handler: internal.notify.close, args: { id: step._id }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
  }
  const idResult = await ctx.db.insert("approvals", { request: step.request, userId, order: step.order, state: "queued" });
  if (idResult.isErr()) return err(idResult.error);
  const id = idResult.value;
  if (step.state === "waiting") {
    const askResult = await ask(ctx, id);
    if (askResult.isErr()) return err(askResult.error);
  }
  return ok();
}
