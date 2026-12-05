import { AppError } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const hello = action({
  docs: "Бот здоровается с сотрудником в личных сообщениях и возвращает номер сообщения",
  callers: { iframe: true },
  pachca: { bot: ["users:read", "messages:create"] },
  args: {},
  handler: async (ctx): Promise<{ messageId: number }> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    const { data: message } = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: user.id, content: `Здравствуйте, ${user.firstName ?? user.nickname}!` } },
    });
    return { messageId: message.id };
  },
});
