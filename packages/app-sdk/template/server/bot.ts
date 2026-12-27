import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";

/** Боту пишут лично, упоминают его в чате или отвечают на его сообщение. Остальную переписку чата обработчик не получает. */
export const onMessage = pachcaEvent({
  docs: "Сохраняет заметку из сообщения боту «/note текст» и отвечает в чат",
  match: { event: "message.new", addressing: ["direct", "mention", "reply"] },
  pachca: { bot: ["messages:create"] },
  calls: [internal.hooks.addFromHook],
  handler: async (ctx, event): Promise<void> => {
    if (!ctx.actor) return; // написал другой бот
    const text = /(?:^|\s)\/note\s+(.+)/s.exec(event.content)?.[1]?.trim().slice(0, 200); // в чате перед командой стоит упоминание
    if (!text) return;
    await ctx.runMutation(internal.hooks.addFromHook, { owner: ctx.actor.id, text });
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "discussion", entityId: event.chat_id, content: `Сохранил заметку: ${text}\n${ctx.app.url}` } },
    });
  },
});
