import { err, ok, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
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

/** Сотрудники чата: опрос «для чата» зовёт только их. Состав читается от имени автора после согласия, без ботов и гостей. */
export const members = action({
  docs: "Читает участников выбранного чата, чтобы опрос увидели только они",
  callers: { ui: true },
  pachca: { user: ["chat_members:read"] },
  args: { chatId: v.string() },
  handler: async (ctx, { chatId }): Promise<Result<string[], AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const ids: string[] = [];
    let cursor: string | undefined;
    for (;;) {
      const listMembersResult = await ctx.pachca.user.members.listMembers({ path: { id: Number(chatId) }, query: { limit: 50, cursor } });
      if (listMembersResult.isErr()) {
        const e = listMembersResult.error;
        if (!denied(e)) return err(e);
        return err({ code: "no_access", status: 409, message: "Участников этого чата прочитать не получилось: проверьте, что вы в нём состоите" });
      }
      const { data, meta } = listMembersResult.value;
      for (const user of data) if (!user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest") ids.push(String(user.id));
      cursor = meta.paginate.nextPage || undefined;
      if (data.length === 0 || !cursor || ids.length > LIMITS.invited) break;
    }
    if (ids.length > LIMITS.invited) return err({ code: "bad_audience", message: `В чате больше ${LIMITS.invited} участников: спросите всю команду` });
    return ok(ids);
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
  handler: async (ctx, { id, chatId }): Promise<Result<"bot" | "user", AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const pollResult = await ctx.runQuery(api.polls.get, { id });
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    const until = poll.closed ? "\nОпрос завершён" : poll.closesAt ? `\nОпрос открыт до ${when(poll.closesAt)}` : "";
    const content = `📊 **${poll.question}**${until}`;
    const widget = { appId: ctx.app.id, name: "card.poll", args: { id }, height: pollHeight(poll), path: `/polls/${id}` };
    const body = { message: { entityType: "discussion" as const, entityId: Number(chatId), content, widget, buttons: [[{ text: poll.closed ? "Посмотреть итоги" : "Проголосовать", url: poll.link }]] } };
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
