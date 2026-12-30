import { err, ok, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job } from "../_generated/server";

/** Последние сообщения чата от имени сотрудника: чужой чат он через приложение не прочитает. */
export const recent = action({
  docs: "Последние 20 сообщений чата от имени сотрудника",
  callers: { ui: true },
  pachca: { user: ["messages:read"] },
  args: { chatId: v.number() },
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const listChatMessagesResult = await ctx.pachca.user.messages.listChatMessages({ query: { chatId: args.chatId, limit: 20 } });
    if (listChatMessagesResult.isErr()) {
      const e = listChatMessagesResult.error;
      if (!(e instanceof PachcaError)) return err(e);
      if (e.status === 429) return err({ code: "busy", status: 429, message: "Пачка просит подождать, повторите через минуту" });
      if (e.status === 403 || e.status === 404) return err({ code: "no_access", status: 403, message: "Этот чат вам недоступен" });
      return err({ code: "not_read", message: "Не получилось прочитать чат" });
    }
    const { data } = listChatMessagesResult.value;
    return ok(data.map((m) => ({ id: m.id, text: m.content })));
  },
});

const PAUSE_SECONDS = 60;

/** Личное сообщение, которое никто не ждёт на экране: при 429 задание повторяет отправку после паузы. */
export const deliver = job({
  docs: "Бот присылает сотруднику личное сообщение. Если Пачка просит подождать, повторяет до трёх раз",
  type: "action",
  args: { userId: v.string(), text: v.string() },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("send", { ...args, attempt: 1 }),
  steps: {
    send: {
      docs: "Отправляет сообщение, при отказе по лимиту возвращается к отправке после паузы, которую назвала Пачка",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { userId: v.string(), text: v.string(), attempt: v.number() },
      handler: async (ctx, { userId, text, attempt }) => {
        const createMessageResult = await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content: text } },
        });
        if (createMessageResult.isErr()) {
          const e = createMessageResult.error;
          if (!(e instanceof PachcaError) || e.status !== 429 || attempt >= 3) return err(e);
          return ctx.job.next("send", { userId, text, attempt: attempt + 1 }, { delay: (e.retryAfter ?? PAUSE_SECONDS * attempt) * 1000 });
        }
        return ok(null);
      },
    },
  },
});
