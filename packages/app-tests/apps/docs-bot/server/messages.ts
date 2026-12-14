import { pachcaEvent } from "../_generated/server";

export const onMessage = pachcaEvent("message.new", {
  docs: "Отвечает на «/idea» кнопками: предложить идею и открыть приложение",
  pachca: { bot: ["messages:create"] },
  handler: async (ctx, event): Promise<void> => {
    if (event.content.trim() !== "/idea") return;
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityId: event.chat_id,
          content: "Есть идея? Расскажите о ней",
          buttons: [
            [{ text: "Предложить идею", data: "idea:new" }],
            [{ text: "Открыть приложение", url: ctx.app.url }],
          ],
        },
      },
    });
  },
});
