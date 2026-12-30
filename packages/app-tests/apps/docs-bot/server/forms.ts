import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { AREAS, MAX_TEXT } from "./lib/form";

export const onSubmit = pachcaEvent({
  docs: "Сохраняет идею из формы и публикует её в чате с кнопкой голосования",
  match: { event: "view.submit", callback_id: "idea" },
  pachca: { bot: ["messages:create"] },
  calls: [internal.ideas.add, internal.ideas.posted],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    if (event.chat_id === null) return ok();
    const text = String(event.data.text ?? "").trim();
    const area = String(event.data.area ?? "");
    if (!text || text.length > MAX_TEXT || !AREAS.some((a) => a.value === area)) {
      const content = `Идея не сохранилась: опишите её текстом до ${MAX_TEXT} символов и выберите тему`;
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
      if (createMessageResult.isErr()) return err(createMessageResult.error);
      return ok();
    }
    const idResult = await ctx.runMutation(internal.ideas.add, { text, area, author: ctx.actor.id });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const createMessageResult2 = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityId: event.chat_id,
          content: `Новая идея: ${text}`,
          buttons: [[{ text: "Поддержать: 0", data: "vote" }]],
        },
      },
    });
    if (createMessageResult2.isErr()) return err(createMessageResult2.error);
    const { data: message } = createMessageResult2.value;
    const runMutationResult = await ctx.runMutation(internal.ideas.posted, { id, messageId: message.id });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});
