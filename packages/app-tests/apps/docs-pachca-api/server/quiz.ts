import { AppError, bot, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

/** Бот «Викторина» уже есть в пространстве. К приложению его подключает администратор. */
export const quizBot = bot({ name: "quiz", scopes: ["messages:create"] });

export const announce = action({
  docs: "Объявляет в чате о викторине от имени бота «Викторина». Объявляет администратор",
  callers: { ui: true },
  pachca: { as: { quiz: ["messages:create"] } },
  args: { chatId: v.number(), text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("О викторине объявляет администратор", { code: "forbidden", status: 403 });
    }
    await ctx.pachca.as(quizBot).messages.createMessage({ body: { message: { entityId: args.chatId, content: args.text } } });
  },
});
