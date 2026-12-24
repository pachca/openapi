import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { requestHeight } from "../shared/card";
import { facts, STATUSES } from "../shared/requests";

type Card = { title: string; emoji: string; text?: string; startsOn?: string; endsOn?: string; sum?: number };

/** Заявка в сообщении бота: значок с названием, главное одной строкой, текст сотрудника цитатой. */
const card = (r: Card): string =>
  [`**${r.emoji} ${r.title}**`, facts(r), r.text?.split("\n").map((line) => `> ${line}`).join("\n")].filter(Boolean).join("\n");

/** Дольше минуты Пачка просит ждать, когда повторы не помогут: исчерпан суточный предел сообщений или отправка остановлена. */
const MAX_WAIT_S = 60;

/** Через сколько миллисекунд повторить запрос, на который Пачка ответила «слишком часто». Повторять не нужно: undefined. */
const retryIn = (e: unknown, attempt: number): number | undefined => {
  if (!(e instanceof PachcaError) || e.status !== 429 || attempt >= 3) return undefined;
  const wait = e.retryAfter ?? MAX_WAIT_S;
  return wait <= MAX_WAIT_S ? wait * 1000 : undefined;
};

/** Заявка дошла до согласующего: личное сообщение с виджетом заявки, в нём кнопки решения. Текст остаётся для уведомления и поиска. */
export const ask = internalAction({
  docs: "Пишет согласующему о заявке с виджетом, где её можно согласовать; если Пачка просит подождать, повторяет позже",
  pachca: { bot: ["messages:create"] },
  calls: ["approvals.byId", "requests.byId", "notify.ask", "approvals.markUndelivered", "approvals.sent"],
  args: { id: v.id("approvals"), attempt: v.optional(v.number()) },
  handler: async (ctx, { id, attempt = 1 }): Promise<void> => {
    const step = await ctx.runQuery(internal.approvals.byId, { id });
    if (!step || step.state !== "waiting" || step.messageId) return;
    const request = await ctx.runQuery(internal.requests.byId, { id: step.request });
    if (!request || request.status !== "pending") return;
    let messageId: number;
    try {
      const { data: message } = await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(step.userId),
            content: `${request.authorName} просит согласовать заявку\n${card(request)}`,
            widget: { appId: ctx.app.id, name: "card.request", args: { id: request._id }, height: requestHeight(request, true), path: `/requests/${request._id}?whose=approve` },
          },
        },
      });
      messageId = message.id;
    } catch (e) {
      const pause = retryIn(e, attempt);
      if (pause !== undefined) {
        await ctx.scheduler.runAfter(pause, internal.notify.ask, { id, attempt: attempt + 1 });
        return;
      }
      await ctx.runMutation(internal.approvals.markUndelivered, { id });
      throw e; // причина останется в журнале
    }
    await ctx.runMutation(internal.approvals.sent, { id, messageId });
  },
});

/** Решение принято, заявку отозвали или согласующего заменили: виджет вместо кнопок показывает ход согласования, ему нужна новая высота. */
export const close = internalAction({
  docs: "Убирает кнопки из сообщения согласующему и дописывает, чем закончилось",
  pachca: { bot: ["messages:update"] },
  calls: ["approvals.byId", "requests.byId", "notify.close", "approvals.closed"],
  args: { id: v.id("approvals"), attempt: v.optional(v.number()) },
  handler: async (ctx, { id, attempt = 1 }): Promise<void> => {
    const step = await ctx.runQuery(internal.approvals.byId, { id });
    if (!step?.messageId || step.state === "waiting") return;
    const request = await ctx.runQuery(internal.requests.byId, { id: step.request });
    if (!request) return;
    const verdict =
      step.state === "approved"
        ? "Вы согласовали"
        : step.state === "rejected"
          ? "Вы отклонили"
          : step.state === "replaced"
            ? "Заявку передали другому согласующему"
            : request.status === "canceled"
              ? "Автор отозвал заявку"
              : `Решение уже принято: ${STATUSES[request.status]!.toLowerCase()}`;
    try {
      await ctx.pachca.bot.messages.updateMessage({
        path: { id: step.messageId },
        body: {
          message: {
            content: `Заявка от ${request.authorName}\n${card(request)}\n**${verdict}**`,
            buttons: [],
            widget: { appId: ctx.app.id, name: "card.request", args: { id: request._id }, height: requestHeight(request, false), path: `/requests/${request._id}?whose=approve` },
          },
        },
      });
    } catch (e) {
      if (!(e instanceof PachcaError)) throw e;
      const pause = retryIn(e, attempt);
      if (pause !== undefined) {
        await ctx.scheduler.runAfter(pause, internal.notify.close, { id, attempt: attempt + 1 });
        return;
      }
      // сообщение удалили: править нечего
    }
    await ctx.runMutation(internal.approvals.closed, { id });
  },
});

/** Итог автору. Об отказе пишет, кто отклонил и почему. */
export const result = internalAction({
  docs: "Сообщает автору, чем закончилось согласование",
  pachca: { bot: ["messages:create"] },
  calls: ["requests.byId"],
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const request = await ctx.runQuery(internal.requests.byId, { id });
    if (!request || (request.status !== "approved" && request.status !== "rejected")) return;
    const refusal = request.steps.find((s) => s.state === "rejected");
    const lines = [
      request.status === "approved" ? "Вашу заявку согласовали" : "Вашу заявку отклонили",
      card(request),
      refusal && `${refusal.name}: ${refusal.comment ?? "без комментария"}`,
    ];
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(request.author),
          content: lines.filter(Boolean).join("\n"),
          buttons: [[{ text: "Открыть заявку", url: `${ctx.app.url}/requests/${id}` }]],
        },
      },
    });
  },
});
