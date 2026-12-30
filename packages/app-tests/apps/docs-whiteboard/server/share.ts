import { err, ok, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const listChatsResult = await ctx.pachca.user.chats.listChats({ query: { personal: false, sort: "last_message_at", order: "desc", limit: 50 } });
    if (listChatsResult.isErr()) return err(listChatsResult.error);
    const { data } = listChatsResult.value;
    return ok(data.map((chat) => ({ value: String(chat.id), label: chat.name })));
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
  handler: async (ctx, { id, chatId }): Promise<Result<"bot" | "user", AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const boardResult = await ctx.runQuery(api.boards.get, { id });
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    const content = `**${board.title}**\nДоска открыта для всех сотрудников: кладите стикеры, рисуйте и голосуйте штампами.`;
    const body = { message: { entityType: "discussion" as const, entityId: Number(chatId), content, buttons: [[{ text: "Открыть доску", url: board.link }]] } };
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body });
    if (createMessageResult.isOk()) return ok("bot");
    if (!denied(createMessageResult.error)) return err(createMessageResult.error); // бота в чате нет: пишем от имени сотрудника
    const createMessageResult2 = await ctx.pachca.user.messages.createMessage({ body });
    if (createMessageResult2.isErr()) {
      const e = createMessageResult2.error;
      if (!denied(e)) return err(e);
      return err({ code: "no_access", status: 409, message: "В этот чат написать не получилось: проверьте, что вы в нём можете писать" });
    }
    return ok("user");
  },
});
