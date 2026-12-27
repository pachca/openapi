import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { action } from "../_generated/server";
import { employee } from "./lib/access";

/** Беседы и каналы сотрудника, самые свежие сверху. Читаются от его имени после согласия. Личных чатов нет: у них пустое название. */
export const chats = action({
  docs: "Показывает ваши чаты, чтобы выбрать, куда отправить доску",
  callers: { ui: true },
  pachca: { user: ["chats:read"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const { data } = await ctx.pachca.user.chats.listChats({ query: { personal: false, sort: "last_message_at", order: "desc", limit: 50 } });
    return data.map((chat) => ({ value: String(chat.id), label: chat.name }));
  },
});

/** Чата нет или в него нельзя: так Пачка отвечает и боту, которого в чате нет. */
const denied = (e: unknown) => e instanceof PachcaError && (e.status === 403 || e.status === 404);

/**
 * Сообщение с кнопкой на доску. Пишет бот приложения, если он состоит в чате: добавить его туда может только автор приложения.
 * В остальные чаты сообщение уходит от имени того, кто нажал «Отправить».
 */
export const send = action({
  docs: "Отправляет в чат название доски с кнопкой, которая её открывает: от бота приложения, а где его нет, от вашего имени",
  callers: { ui: true },
  pachca: { bot: ["messages:create"], user: ["messages:create"] },
  calls: [api.boards.get],
  args: { id: v.id("boards"), chatId: v.string() },
  handler: async (ctx, { id, chatId }): Promise<"bot" | "user"> => {
    employee(ctx.actor);
    const board = await ctx.runQuery(api.boards.get, { id });
    const content = `**${board.title}**\nДоска открыта для всех сотрудников: кладите стикеры, рисуйте и голосуйте штампами.`;
    const body = { message: { entityType: "discussion" as const, entityId: Number(chatId), content, buttons: [[{ text: "Открыть доску", url: board.link }]] } };
    try {
      await ctx.pachca.bot.messages.createMessage({ body });
      return "bot";
    } catch (e) {
      if (!denied(e)) throw e; // бота в чате нет: пишем от имени сотрудника
    }
    try {
      await ctx.pachca.user.messages.createMessage({ body });
      return "user";
    } catch (e) {
      if (!denied(e)) throw e;
      throw new AppError("В этот чат написать не получилось: проверьте, что вы в нём можете писать", { code: "no_access", status: 409 });
    }
  },
});
