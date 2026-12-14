import { PachcaError, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { ideaForm } from "./lib/form";

export const onClick = pachcaEvent("button.click", {
  docs: "Открывает форму идеи по кнопке и засчитывает голос за идею",
  pachca: { bot: ["messages:create", "messages:update", "views:write"] },
  calls: ["ideas.vote"],
  handler: async (ctx, event): Promise<void> => {
    const [action, value] = event.data.split(":");

    if (action === "idea") {
      try {
        await ctx.pachca.bot.views.openView({ body: ideaForm(event.trigger_id) });
      } catch (e) {
        if (!(e instanceof PachcaError) || e.status !== 410) throw e;
        const content = "Форма не успела открыться, нажмите кнопку ещё раз";
        await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
      }
      return;
    }

    const id = Number(value);
    if (action !== "vote" || !Number.isSafeInteger(id) || id < 1) return;
    const result = await ctx.runMutation(internal.ideas.vote, {
      id: id as Id<"ideas">,
      userId: String(event.user_id),
      messageId: event.message_id,
    });
    if (!result) return;
    await ctx.pachca.bot.messages.updateMessage({
      path: { id: event.message_id },
      body: { message: { buttons: [[{ text: `Поддержать: ${result.votes}`, data: event.data }]] } },
    });
  },
});
