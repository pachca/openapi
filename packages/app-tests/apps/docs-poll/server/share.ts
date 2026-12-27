import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { action } from "../_generated/server";
import { pollHeight } from "../shared/card";
import { when } from "../shared/terms";
import { LIMITS } from "../shared/limits";
import { employee } from "./lib/access";

/** Беседы и каналы сотрудника, самые свежие сверху. Читаются от его имени после согласия. Личных чатов нет: у них пустое название. */
export const chats = action({
  docs: "Показывает ваши чаты, чтобы выбрать, куда отправить опрос",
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

/** Сотрудники чата: опрос «для чата» зовёт только их. Состав читается от имени автора после согласия, без ботов и гостей. */
export const members = action({
  docs: "Читает участников выбранного чата, чтобы опрос увидели только они",
  callers: { ui: true },
  pachca: { user: ["chat_members:read"] },
  args: { chatId: v.string() },
  handler: async (ctx, { chatId }): Promise<string[]> => {
    employee(ctx.actor);
    const ids: string[] = [];
    let cursor: string | undefined;
    try {
      for (;;) {
        const { data, meta } = await ctx.pachca.user.members.listMembers({ path: { id: Number(chatId) }, query: { limit: 50, cursor } });
        for (const user of data) if (!user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest") ids.push(String(user.id));
        cursor = meta.paginate.nextPage || undefined;
        if (data.length === 0 || !cursor || ids.length > LIMITS.invited) break;
      }
    } catch (e) {
      if (!denied(e)) throw e;
      throw new AppError("Участников этого чата прочитать не получилось: проверьте, что вы в нём состоите", { code: "no_access", status: 409 });
    }
    if (ids.length > LIMITS.invited) throw new AppError(`В чате больше ${LIMITS.invited} участников: спросите всю команду`, { code: "bad_audience" });
    return ids;
  },
});

/**
 * Сообщение с опросом: голосуют прямо в чате, а кнопка открывает опрос целиком. Пишет бот приложения, если он состоит в чате: добавить его туда может только автор приложения.
 * В остальные чаты сообщение уходит от имени того, кто нажал «Отправить». У завершённого опроса кнопка ведёт к итогам.
 */
export const send = action({
  docs: "Отправляет в чат опрос, в котором голосуют прямо в сообщении: от бота приложения, а где его нет, от вашего имени",
  callers: { ui: true },
  pachca: { bot: ["messages:create"], user: ["messages:create"] },
  calls: [api.polls.get],
  args: { id: v.id("polls"), chatId: v.string() },
  handler: async (ctx, { id, chatId }): Promise<"bot" | "user"> => {
    employee(ctx.actor);
    const poll = await ctx.runQuery(api.polls.get, { id });
    const until = poll.closed ? "\nОпрос завершён" : poll.closesAt ? `\nОпрос открыт до ${when(poll.closesAt)}` : "";
    const content = `📊 **${poll.question}**${until}`;
    const widget = { appId: ctx.app.id, name: "card.poll", args: { id }, height: pollHeight(poll), path: `/polls/${id}` };
    const body = { message: { entityType: "discussion" as const, entityId: Number(chatId), content, widget, buttons: [[{ text: poll.closed ? "Посмотреть итоги" : "Проголосовать", url: poll.link }]] } };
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
