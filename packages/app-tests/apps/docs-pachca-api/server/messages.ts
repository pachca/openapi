import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalAction } from "../_generated/server";

/** Последние сообщения чата от имени сотрудника: чужой чат он через приложение не прочитает. */
export const recent = action({
  docs: "Последние 20 сообщений чата от имени сотрудника",
  callers: { ui: true },
  pachca: { user: ["messages:read"] },
  args: { chatId: v.number() },
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    try {
      const { data } = await ctx.pachca.user.messages.listChatMessages({ query: { chatId: args.chatId, limit: 20 } });
      return data.map((m) => ({ id: m.id, text: m.content }));
    } catch (e) {
      if (!(e instanceof PachcaError)) throw e;
      if (e.status === 429) throw new AppError("Пачка просит подождать, повторите через минуту", { code: "busy", status: 429 });
      if (e.status === 403 || e.status === 404) throw new AppError("Этот чат вам недоступен", { code: "no_access", status: 403 });
      throw new AppError("Не получилось прочитать чат", { code: "not_read" });
    }
  },
});

/** Дольше минуты Пачка просит ждать, когда исчерпан суточный предел сообщений: попытки только удлиняют паузу. */
const MAX_WAIT_S = 60;

/** Личное сообщение, которое никто не ждёт на экране: при 429 задание ставит себя ещё раз через срок, который назвала Пачка. */
export const deliver = internalAction({
  docs: "Бот присылает сотруднику личное сообщение. Если Пачка просит подождать, повторяет до трёх раз",
  pachca: { bot: ["messages:create"] },
  calls: ["messages.deliver"],
  args: { userId: v.string(), text: v.string(), attempt: v.optional(v.number()) },
  handler: async (ctx, { userId, text, attempt = 1 }): Promise<void> => {
    try {
      await ctx.pachca.bot.messages.createMessage({
        body: { message: { entityType: "user", entityId: Number(userId), content: text } },
      });
    } catch (e) {
      if (!(e instanceof PachcaError) || e.status !== 429 || attempt >= 3) throw e;
      const wait = e.retryAfter ?? MAX_WAIT_S;
      if (wait > MAX_WAIT_S) throw e;
      await ctx.scheduler.runAfter(wait * 1000, internal.messages.deliver, { userId, text, attempt: attempt + 1 });
    }
  },
});
