import { PachcaError, v, type Doc } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import type schema from "../schema";
import { daysIn, period } from "../shared/dates";
import { KINDS, STATUSES } from "../shared/kinds";
import { fullName } from "./lib/people";

const summary = (r: Doc<typeof schema, "requests">): string =>
  `${KINDS[r.kind]}, ${period(r.startsOn, r.endsOn)}, дней: ${daysIn(r.startsOn, r.endsOn)}${r.comment ? `\n${r.comment}` : ""}`;

const RETRY_MS = 60_000;

/** Новая заявка: личное сообщение согласующему с кнопками. */
export const ask = internalAction({
  docs: "Пишет согласующему о новой заявке с кнопками; при перегрузке API повторяет позже",
  pachca: { bot: ["users:read", "messages:create"] },
  calls: ["requests.byId", "notify.ask", "requests.markUndelivered", "requests.sent"],
  args: { id: v.id("requests"), attempt: v.optional(v.number()) },
  handler: async (ctx, { id, attempt = 1 }): Promise<void> => {
    const request = await ctx.runQuery(internal.requests.byId, { id });
    if (!request || request.status !== "new" || request.messageId) return;
    let messageId: number;
    let authorName: string;
    try {
      const { data: author } = await ctx.pachca.bot.users.getUser({ path: { id: Number(request.author) } });
      authorName = fullName(author);
      const { data: message } = await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(request.approver),
            content: `${authorName} просит согласовать заявку\n${summary(request)}`,
            buttons: [
              [
                { text: "Согласовать", data: `approve:${id}` },
                { text: "Отклонить", data: `reject:${id}` },
              ],
              [{ text: "Открыть заявки", url: ctx.app.url }],
            ],
          },
        },
      });
      messageId = message.id;
    } catch (e) {
      if (e instanceof PachcaError && e.status === 429 && attempt < 3) {
        await ctx.scheduler.runAfter(RETRY_MS, internal.notify.ask, { id, attempt: attempt + 1 });
        return;
      }
      await ctx.runMutation(internal.requests.markUndelivered, { id });
      throw e; // причина останется в журнале
    }
    await ctx.runMutation(internal.requests.sent, { id, approver: request.approver, messageId, authorName });
  },
});

/** Решение или отзыв: сообщение согласующему остаётся без кнопок, заявитель узнаёт решение. */
export const changed = internalAction({
  docs: "Убирает кнопки из сообщения согласующему и сообщает заявителю решение",
  pachca: { bot: ["messages:update", "messages:create"] },
  calls: ["requests.byId"],
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const request = await ctx.runQuery(internal.requests.byId, { id });
    if (!request) return;
    const status = STATUSES[request.status];
    if (request.messageId) {
      try {
        await ctx.pachca.bot.messages.updateMessage({
          path: { id: request.messageId },
          body: { message: { content: `${request.authorName ?? "Заявка"}: ${summary(request)}\n**${status}**`, buttons: [] } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // сообщение удалили: заявитель всё равно узнает решение
      }
    }
    if (request.status === "canceled") return;
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(request.author), content: `${summary(request)}\n**${status}**` } },
    });
  },
});

/** Накануне первого дня: напоминание заявителю и согласующему. */
export const remind = internalAction({
  docs: "Напоминает заявителю и согласующему накануне первого дня",
  pachca: { bot: ["messages:create"] },
  calls: ["requests.byId"],
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const request = await ctx.runQuery(internal.requests.byId, { id });
    if (!request || request.status !== "approved") return;
    const content = `Завтра начинается: ${summary(request)}\n${request.authorName ?? ""}`;
    for (const userId of [request.author, request.approver]) {
      try {
        await ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: Number(userId), content } } });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, второй напоминание получит
      }
    }
  },
});
