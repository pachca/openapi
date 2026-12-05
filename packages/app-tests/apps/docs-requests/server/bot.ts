import type { Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";

const REFUSALS = {
  foreign: "Решение по этой заявке принимаете не вы",
  closed: "По этой заявке решения больше не нужно",
};

export const onClick = pachcaEvent("button.click", {
  docs: "Решение по заявке кнопкой под сообщением; при отказе объясняет причину",
  pachca: { bot: ["messages:create"] },
  calls: ["requests.decideByButton"],
  handler: async (ctx, event): Promise<void> => {
    const [action, number] = event.data.split(":");
    const id = Number(number);
    if ((action !== "approve" && action !== "reject") || !Number.isSafeInteger(id) || id < 1) return;
    const outcome = await ctx.runMutation(internal.requests.decideByButton, {
      id: id as Id<"requests">,
      userId: String(event.user_id),
      approve: action === "approve",
    });
    if (outcome === "done") return; // сообщение правит internal.notify.changed
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: event.chat_id, content: REFUSALS[outcome] } },
    });
  },
});
