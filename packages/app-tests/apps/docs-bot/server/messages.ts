import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { pachcaEvent } from "../_generated/server";

export const onMessage = pachcaEvent({
  docs: "Отвечает на «/idea» кнопками: предложить идею и открыть приложение",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  pachca: { bot: ["messages:create"] },
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    if (event.content.trim() !== "/idea") return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityId: event.chat_id,
          content: "Есть идея? Расскажите о ней",
          buttons: [
            [{ text: "Предложить идею", data: "idea" }],
            [{ text: "Открыть приложение", url: ctx.app.url }],
          ],
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
