import { AppError, v } from "@pachca/app-sdk/server";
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
  scheduler: { bot: ["notify.ask", "notify.close", "notify.result"] },
  args: { request: v.id("requests"), approve: v.boolean(), comment: v.optional(v.string()) },
  handler: async (ctx, { request, approve, comment }): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const reason = (comment ?? "").trim();
    if (reason.length > LIMITS.comment) throw new AppError(`Комментарий до ${LIMITS.comment} символов`, { code: "bad_comment" });
    if (!approve && !reason) throw new AppError("Напишите причину: её увидит автор заявки", { code: "bad_comment" });
    const outcome = await settle(ctx, request, userId, approve, reason);
    if (outcome !== "done") throw new AppError(REFUSALS[outcome], { code: outcome === "foreign" ? "not_found" : "closed", status: outcome === "foreign" ? 404 : 409 });
  },
});

/** Бросать отказ некому: кнопку нажали в чате. Мутация возвращает исход, бот отвечает сам. */
export const decideByBot = mutation({
  docs: "Решение по заявке кнопкой под сообщением бота или из его формы",
  db: { write: ["requests", "approvals"] },
  scheduler: { bot: ["notify.ask", "notify.close", "notify.result"] },
  args: { request: v.id("requests"), userId: v.string(), approve: v.boolean(), comment: v.optional(v.string()) },
  handler: (ctx, { request, userId, approve, comment }): Promise<Outcome> => settle(ctx, request, userId, approve, comment?.slice(0, LIMITS.comment)),
});

/** Согласующий в отпуске или ушёл: администратор ставит на его место другого, бот пишет новому. */
export const replace = mutation({
  docs: "Заменяет согласующего в заявке, которая ещё ждёт решения",
  callers: { ui: true },
  audiences: [managers],
  db: { read: ["people"], write: ["requests", "approvals"] },
  scheduler: { bot: ["notify.ask", "notify.close", "notify.result"] },
  args: { id: v.id("approvals"), userId: v.string() },
  handler: async (ctx, { id, userId }): Promise<void> => {
    employee(ctx.actor);
    const step = await ctx.db.get("approvals", id);
    const request = step && (await ctx.db.get("requests", step.request));
    if (!step || !request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (request.status !== "pending" || (step.state !== "waiting" && step.state !== "queued")) {
      throw new AppError("Этот согласующий уже ответил", { code: "closed", status: 409 });
    }
    if (userId === request.author) throw new AppError("Свою заявку согласовать нельзя", { code: "bad_approver" });
    if (!(await isMember(ctx, userId))) throw new AppError("Согласующим может быть только сотрудник", { code: "bad_approver" });
    const steps = await stepsOf(ctx, request._id);
    if (steps.some((s) => s.userId === userId && s.state !== "replaced")) throw new AppError("Этот сотрудник уже согласует заявку", { code: "bad_approver" });
    await replaceStep(ctx, step, userId);
  },
});

/** Бот не смог написать согласующему: автор отправляет заявку ему ещё раз. */
export const resend = mutation({
  docs: "Отправляет согласующим недоставленное сообщение о заявке ещё раз",
  callers: { ui: true },
  db: { read: ["requests"], write: ["approvals"] },
  scheduler: { bot: ["notify.ask"] },
  args: { request: v.id("requests") },
  handler: async (ctx, { request: id }): Promise<void> => {
    const me = employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    if (!request || request.author !== me.id) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    for (const step of await stepsOf(ctx, id)) {
      if (step.state !== "waiting" || !step.undelivered) continue;
      await ctx.db.patch("approvals", step._id, { undelivered: null });
      await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.ask, args: { id: step._id } });
    }
  },
});

export const byId = query({
  docs: "Строка согласующего: её читают сообщения бота",
  db: { read: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: (ctx, { id }) => ctx.db.get("approvals", id),
});

/** Пока бот писал, согласующий мог решить с экрана или его заменили: тогда кнопки под свежим сообщением убираем сразу. */
export const sent = mutation({
  docs: "Запоминает сообщение бота согласующему",
  db: { write: ["approvals"] },
  scheduler: { bot: ["notify.close"] },
  args: { id: v.id("approvals"), messageId: v.number() },
  handler: async (ctx, { id, messageId }): Promise<void> => {
    const step = await ctx.db.get("approvals", id);
    if (!step) return;
    await ctx.db.patch("approvals", id, { messageId, undelivered: null });
    if (step.state !== "waiting") await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.close, args: { id } });
  },
});

export const closed = mutation({
  docs: "Забывает сообщение согласующему: кнопок под ним больше нет",
  db: { write: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: async (ctx, { id }): Promise<void> => {
    if (await ctx.db.get("approvals", id)) await ctx.db.patch("approvals", id, { messageId: null });
  },
});

export const markUndelivered = mutation({
  docs: "Отмечает, что сообщение согласующему не доставлено",
  db: { write: ["approvals"] },
  args: { id: v.id("approvals") },
  handler: async (ctx, { id }): Promise<void> => {
    if (await ctx.db.get("approvals", id)) await ctx.db.patch("approvals", id, { undelivered: true });
  },
});
