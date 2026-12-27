import { PachcaError } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { ideaForm } from "./lib/form";

export const openForm = pachcaEvent({
  docs: "Открывает форму идеи по кнопке «Предложить идею»",
  match: { event: "button.click", data: "idea" },
  pachca: { bot: ["messages:create", "views:write"] },
  handler: async (ctx, event): Promise<void> => {
    try {
      await ctx.pachca.bot.views.openView({ body: ideaForm(event.trigger_id) });
    } catch (e) {
      if (!(e instanceof PachcaError) || e.status !== 410) throw e;
      const content = "Форма не успела открыться, нажмите кнопку ещё раз";
      await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
    }
  },
});

export const support = pachcaEvent({
  docs: "Засчитывает голос за идею по кнопке «Поддержать»",
  match: { event: "button.click", data: "vote" },
  pachca: { bot: ["messages:update"] },
  calls: [internal.ideas.vote],
  handler: async (ctx, event): Promise<void> => {
    const votes = await ctx.runMutation(internal.ideas.vote, { messageId: event.message_id, userId: ctx.actor.id });
    if (votes === null) return;
    await ctx.pachca.bot.messages.updateMessage({
      path: { id: event.message_id },
      body: { message: { buttons: [[{ text: `Поддержать: ${votes}`, data: "vote" }]] } },
    });
  },
});
