import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/requests";
import { employee } from "./lib/access";
import { managers } from "./audiences";
import { replace as replaceStep, settle, stepsOf, type Outcome } from "./lib/route";
import { isMember } from "./people";

const REFUSALS: Record<Exclude<Outcome, "done">, string> = {
  foreign: "Заявка не найдена",
  closed: "По этой заявке решения от вас не нужно",
};

export const decide = mutation({
  docs: "Согласует или отклоняет заявку с экрана приложения. Отказ только с причиной",
  callers: { ui: true },
  db: { write: ["requests", "approvals"] },
  schedules: { bot: [internal.notify.ask, internal.notify.close, internal.notify.result] },
  args: { request: v.id("requests"), approve: v.boolean(), comment: v.optional(v.string()) },
  handler: async (ctx, { request, approve, comment }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: userId } = employeeResult.value;
    const reason = (comment ?? "").trim();
    if (reason.length > LIMITS.comment) return err({ code: "bad_comment", message: `Комментарий до ${LIMITS.comment} символов` });
    if (!approve && !reason) return err({ code: "bad_comment", message: "Напишите причину: её увидит автор заявки" });
    const outcomeResult = await settle(ctx, request, userId, approve, reason);
    if (outcomeResult.isErr()) return err(outcomeResult.error);
    const outcome = outcomeResult.value;
    if (outcome !== "done") return err({ code: outcome === "foreign" ? "not_found" : "closed", status: outcome === "foreign" ? 404 : 409, message: REFUSALS[outcome] });
    return ok();
  },
});

/** Согласующий в отпуске или ушёл: администратор ставит на его место другого, бот пишет новому. */
export const replace = mutation({
  docs: "Заменяет согласующего в заявке, которая ещё ждёт решения",
  callers: { ui: true },
  audiences: [managers],
  db: { read: ["people"], write: ["requests", "approvals"] },
  schedules: { bot: [internal.notify.ask, internal.notify.close, internal.notify.result] },
  args: { id: v.id("approvals"), userId: v.string() },
  handler: async (ctx, { id, userId }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const step = await ctx.db.get("approvals", id).unwrapOr(null);
    const request = step && (await ctx.db.get("requests", step.request).unwrapOr(null));
    if (!step || !request) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    if (request.status !== "pending" || (step.state !== "waiting" && step.state !== "queued")) {
      return err({ code: "closed", status: 409, message: "Этот согласующий уже ответил" });
    }
    if (userId === request.author) return err({ code: "bad_approver", message: "Свою заявку согласовать нельзя" });
    if (!(await isMember(ctx, userId))) return err({ code: "bad_approver", message: "Согласующим может быть только сотрудник" });
    const steps = await stepsOf(ctx, request._id);
    if (steps.some((s) => s.userId === userId && s.state !== "replaced")) return err({ code: "bad_approver", message: "Этот сотрудник уже согласует заявку" });
    const replaceStepResult = await replaceStep(ctx, step, userId);
    if (replaceStepResult.isErr()) return err(replaceStepResult.error);
    return ok();
  },
});

/** Бот не смог написать согласующему: автор отправляет заявку ему ещё раз. */
export const resend = mutation({
  docs: "Отправляет согласующим недоставленное сообщение о заявке ещё раз",
  callers: { ui: true },
  db: { read: ["requests"], write: ["approvals"] },
  schedules: { bot: [internal.notify.ask] },
  args: { request: v.id("requests") },
  handler: async (ctx, { request: id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request || request.author !== me.id) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    for (const step of await stepsOf(ctx, id)) {
      if (step.state !== "waiting" || !step.undelivered) continue;
      const patchResult = await ctx.db.patch("approvals", step._id, { undelivered: null });
      if (patchResult.isErr()) return err(patchResult.error);
      const createResult = await ctx.schedules.create({ name: "Написать согласующему", as: "bot", handler: internal.notify.ask, args: { id: step._id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    return ok();
  },
});

export const byId = query({
  docs: "Строка согласующего: её читают сообщения бота",
  db: { read: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: (ctx, { id }) => ctx.db.get("approvals", id),
});

/** Пока бот писал, согласующий мог решить с экрана или его заменили: тогда ответ `true`, кнопки под свежим сообщением уже не нужны. */
export const sent = mutation({
  docs: "Запоминает сообщение бота согласующему и говорит, пора ли убрать под ним кнопки",
  db: { write: ["approvals"] },
  args: { id: v.id("approvals"), messageId: v.number() },
  handler: async (ctx, { id, messageId }): Promise<Result<boolean, AppFailure>> => {
    const step = await ctx.db.get("approvals", id).unwrapOr(null);
    if (!step) return ok(false);
    const patchResult = await ctx.db.patch("approvals", id, { messageId, undelivered: null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok(step.state !== "waiting");
  },
});

export const closed = mutation({
  docs: "Забывает сообщение согласующему: кнопок под ним больше нет",
  db: { write: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    if (await ctx.db.get("approvals", id).unwrapOr(null)) {
      const patchResult = await ctx.db.patch("approvals", id, { messageId: null });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});

export const markUndelivered = mutation({
  docs: "Отмечает, что сообщение согласующему не доставлено",
  db: { write: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    if (await ctx.db.get("approvals", id).unwrapOr(null)) {
      const patchResult = await ctx.db.patch("approvals", id, { undelivered: true });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
