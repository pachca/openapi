import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { AREAS, MAX_TEXT } from "./lib/form";

export const onSubmit = pachcaEvent("view.submit", {
  docs: "Сохраняет идею из формы и публикует её в чате с кнопкой голосования",
  pachca: { bot: ["messages:create"] },
  calls: ["ideas.add", "ideas.posted"],
  handler: async (ctx, event): Promise<void> => {
    if (event.callback_id !== "idea" || event.chat_id === null) return;
    const text = String(event.data.text ?? "").trim();
    const area = String(event.data.area ?? "");
    if (!text || text.length > MAX_TEXT || !AREAS.some((a) => a.value === area)) {
      const content = `Идея не сохранилась: опишите её текстом до ${MAX_TEXT} символов и выберите тему`;
      await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
      return;
    }
    const id = await ctx.runMutation(internal.ideas.add, { text, area, author: String(event.user_id) });
    const { data: message } = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityId: event.chat_id,
          content: `Новая идея: ${text}`,
          buttons: [[{ text: "Поддержать: 0", data: `vote:${id}` }]],
        },
      },
    });
    await ctx.runMutation(internal.ideas.posted, { id, messageId: message.id });
  },
});
