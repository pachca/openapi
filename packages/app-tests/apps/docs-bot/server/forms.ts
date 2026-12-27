import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { AREAS, MAX_TEXT } from "./lib/form";

export const onSubmit = pachcaEvent({
  docs: "Сохраняет идею из формы и публикует её в чате с кнопкой голосования",
  match: { event: "view.submit", callback_id: "idea" },
  pachca: { bot: ["messages:create"] },
  calls: [internal.ideas.add, internal.ideas.posted],
  handler: async (ctx, event): Promise<void> => {
    if (event.chat_id === null) return;
    const text = String(event.data.text ?? "").trim();
    const area = String(event.data.area ?? "");
    if (!text || text.length > MAX_TEXT || !AREAS.some((a) => a.value === area)) {
      const content = `Идея не сохранилась: опишите её текстом до ${MAX_TEXT} символов и выберите тему`;
      await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
      return;
    }
    const id = await ctx.runMutation(internal.ideas.add, { text, area, author: ctx.actor.id });
    const { data: message } = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityId: event.chat_id,
          content: `Новая идея: ${text}`,
          buttons: [[{ text: "Поддержать: 0", data: "vote" }]],
        },
      },
    });
    await ctx.runMutation(internal.ideas.posted, { id, messageId: message.id });
  },
});
