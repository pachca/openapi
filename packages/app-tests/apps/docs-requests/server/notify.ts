import { err, ok, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";
import { requestHeight } from "../shared/card";
import { facts, STATUSES } from "../shared/requests";

type Card = { title: string; emoji: string; text?: string; startsOn?: string; endsOn?: string; sum?: number };

/** Заявка в сообщении бота: значок с названием, главное одной строкой, текст сотрудника цитатой. */
const card = (r: Card): string =>
  [`**${r.emoji} ${r.title}**`, facts(r), r.text?.split("\n").map((line) => `> ${line}`).join("\n")].filter(Boolean).join("\n");

const RETRY_MS = 60_000;

/** Заявка дошла до согласующего: личное сообщение с виджетом заявки, в нём кнопки решения. Текст остаётся для уведомления и поиска. */
export const ask = job({
  docs: "Пишет согласующему о заявке с виджетом, где её можно согласовать; если Пачка просит подождать, повторяет позже",
  type: "action",
  args: { id: v.id("approvals") },
  returns: v.null(),
  handler: (ctx, { id }) => ctx.job.next("send", { id, attempt: 1 }),
  steps: {
    send: {
      docs: "Отправляет сообщение с виджетом заявки",
      type: "action",
      pachca: { bot: ["messages:create"] },
      calls: [internal.approvals.byId, internal.requests.byId, internal.approvals.markUndelivered, internal.approvals.sent, internal.notify.close],
      args: { id: v.id("approvals"), attempt: v.number() },
      handler: async (ctx, { id, attempt }) => {
        const stepResult = await ctx.runQuery(internal.approvals.byId, { id });
        if (stepResult.isErr()) return err(stepResult.error);
        const step = stepResult.value;
        if (!step || step.state !== "waiting" || step.messageId) return ok(null);
        const requestResult = await ctx.runQuery(internal.requests.byId, { id: step.request });
        if (requestResult.isErr()) return err(requestResult.error);
        const request = requestResult.value;
        if (!request || request.status !== "pending") return ok(null);
        const createMessageResult = await ctx.pachca.bot.messages.createMessage({
          body: {
            message: {
              entityType: "user",
              entityId: Number(step.userId),
              content: `${request.authorName} просит согласовать заявку\n${card(request)}`,
              widget: { appId: ctx.app.id, name: "card.request", args: { id: request._id }, height: requestHeight(request, true), path: `/requests/${request._id}?whose=approve` },
            },
          },
        });
        if (createMessageResult.isErr()) {
          const e = createMessageResult.error;
          if (e instanceof PachcaError && e.status === 429 && attempt < 3) return ctx.job.next("send", { id, attempt: attempt + 1 }, { delay: RETRY_MS });
          const runMutationResult = await ctx.runMutation(internal.approvals.markUndelivered, { id });
          if (runMutationResult.isErr()) return err(runMutationResult.error);
          return err(e); // причина останется в журнале
        }
        const { data: message } = createMessageResult.value;
        const messageId = message.id;
        const settledResult = await ctx.runMutation(internal.approvals.sent, { id, messageId });
        if (settledResult.isErr()) return err(settledResult.error);
        const settled = settledResult.value;
        return settled ? ctx.job.call(internal.notify.close, { id }) : ok(null);
      },
    },
  },
});

/** Решение принято, заявку отозвали или согласующего заменили: виджет вместо кнопок показывает ход согласования, ему нужна новая высота. */
export const close = job({
  docs: "Убирает кнопки из сообщения согласующему и дописывает, чем закончилось; если Пачка просит подождать, повторяет позже",
  type: "action",
  args: { id: v.id("approvals") },
  returns: v.null(),
  handler: (ctx, { id }) => ctx.job.next("update", { id, attempt: 1 }),
  steps: {
    update: {
      docs: "Правит сообщение с виджетом заявки",
      type: "action",
      pachca: { bot: ["messages:update"] },
      calls: [internal.approvals.byId, internal.requests.byId, internal.approvals.closed],
      args: { id: v.id("approvals"), attempt: v.number() },
      handler: async (ctx, { id, attempt }) => {
        const stepResult = await ctx.runQuery(internal.approvals.byId, { id });
        if (stepResult.isErr()) return err(stepResult.error);
        const step = stepResult.value;
        if (!step?.messageId || step.state === "waiting") return ok(null);
        const requestResult = await ctx.runQuery(internal.requests.byId, { id: step.request });
        if (requestResult.isErr()) return err(requestResult.error);
        const request = requestResult.value;
        if (!request) return ok(null);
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
        const updateMessageResult = await ctx.pachca.bot.messages.updateMessage({
          path: { id: step.messageId },
          body: {
            message: {
              content: `Заявка от ${request.authorName}\n${card(request)}\n**${verdict}**`,
              buttons: [],
              widget: { appId: ctx.app.id, name: "card.request", args: { id: request._id }, height: requestHeight(request, false), path: `/requests/${request._id}?whose=approve` },
            },
          },
        });
        if (updateMessageResult.isErr()) {
          const e = updateMessageResult.error;
          if (!(e instanceof PachcaError)) return err(e);
          if (e.status === 429 && attempt < 3) return ctx.job.next("update", { id, attempt: attempt + 1 }, { delay: RETRY_MS });
          // сообщение удалили: править нечего
        }
        const runMutationResult = await ctx.runMutation(internal.approvals.closed, { id });
        if (runMutationResult.isErr()) return err(runMutationResult.error);
        return ok(null);
      },
    },
  },
});

/** Итог автору. Об отказе пишет, кто отклонил и почему. */
export const result = job({
  docs: "Сообщает автору, чем закончилось согласование",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.requests.byId],
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const requestResult = await ctx.runQuery(internal.requests.byId, { id });
    if (requestResult.isErr()) return err(requestResult.error);
    const request = requestResult.value;
    if (!request || (request.status !== "approved" && request.status !== "rejected")) return ok();
    const refusal = request.steps.find((s) => s.state === "rejected");
    const lines = [
      request.status === "approved" ? "Вашу заявку согласовали" : "Вашу заявку отклонили",
      card(request),
      refusal && `${refusal.name}: ${refusal.comment ?? "без комментария"}`,
    ];
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(request.author),
          content: lines.filter(Boolean).join("\n"),
          buttons: [[{ text: "Открыть заявку", url: `${ctx.app.url}/requests/${id}` }]],
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
