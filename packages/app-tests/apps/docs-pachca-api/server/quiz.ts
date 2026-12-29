import { type Result, type AppFailure, err, ok, bot, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

/** Бот «Викторина» уже есть в пространстве. К приложению его подключает администратор. */
export const quizBot = bot({ name: "quiz", scopes: ["messages:create"] });

export const announce = action({
  docs: "Объявляет в чате о викторине от имени бота «Викторина». Объявляет администратор",
  callers: { ui: true },
  pachca: { as: { quiz: ["messages:create"] } },
  args: { chatId: v.number(), text: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "О викторине объявляет администратор" });
    }
    const createMessageResult = await ctx.pachca.as(quizBot).messages.createMessage({ body: { message: { entityId: args.chatId, content: args.text } } });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
