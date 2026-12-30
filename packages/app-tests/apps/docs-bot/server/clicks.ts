import { type Result, type AppFailure, err, ok, PachcaError } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { ideaForm } from "./lib/form";

export const openForm = pachcaEvent({
  docs: "Открывает форму идеи по кнопке «Предложить идею»",
  match: { event: "button.click", data: "idea" },
  pachca: { bot: ["messages:create", "views:write"] },
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const openViewResult = await ctx.pachca.bot.views.openView({ body: ideaForm(event.trigger_id) });
    if (openViewResult.isErr()) {
      const e = openViewResult.error;
      if (!(e instanceof PachcaError) || e.status !== 410) return err(e);
      const content = "Форма не успела открыться, нажмите кнопку ещё раз";
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
      if (createMessageResult.isErr()) return err(createMessageResult.error);
    }
    return ok();
  },
});

export const support = pachcaEvent({
  docs: "Засчитывает голос за идею по кнопке «Поддержать»",
  match: { event: "button.click", data: "vote" },
  pachca: { bot: ["messages:update"] },
  calls: [internal.ideas.vote],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    // Нажатия идут параллельно, и правка с меньшим числом может дойти последней. Поэтому после правки число сверяем:
    // повторный вызов голос не добавляет, а возвращает, сколько их теперь
    for (let shown: number | undefined; ; ) {
      const votesResult = await ctx.runMutation(internal.ideas.vote, { messageId: event.message_id, userId: ctx.actor.id });
      if (votesResult.isErr()) return err(votesResult.error);
      const votes = votesResult.value;
      if (votes === null || votes === shown) return ok();
      const updateMessageResult = await ctx.pachca.bot.messages.updateMessage({
        path: { id: event.message_id },
        body: { message: { buttons: [[{ text: `Поддержать: ${votes}`, data: "vote" }]] } },
      });
      if (updateMessageResult.isErr()) return err(updateMessageResult.error);
      shown = votes;
    }
  },
});
