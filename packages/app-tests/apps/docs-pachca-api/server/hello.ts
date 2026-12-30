import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const hello = action({
  docs: "Бот здоровается с сотрудником в личных сообщениях и возвращает номер сообщения",
  callers: { ui: true },
  pachca: { bot: ["users:read", "messages:create"] },
  args: {},
  handler: async (ctx): Promise<Result<{ messageId: number }, AppFailure>> => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    if (getUserResult.isErr()) return err(getUserResult.error);
    const { data: user } = getUserResult.value;
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: user.id, content: `Здравствуйте, ${user.firstName ?? user.nickname}!` } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    const { data: message } = createMessageResult.value;
    return ok({ messageId: message.id });
  },
});
