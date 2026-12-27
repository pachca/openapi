import type { Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { pageText } from "./notify";

const callOf = (data: string): Id<"calls"> | undefined => {
  const id = Number(data.startsWith("take:") ? data.slice(5) : NaN);
  return Number.isSafeInteger(id) && id > 0 ? (id as Id<"calls">) : undefined;
};

export const onClick = pachcaEvent({
  docs: "Кнопка «Беру» под вызовом: записывает, кто взял вызов, и убирает кнопку из сообщения",
  match: { event: "button.click" },
  pachca: { bot: ["messages:update"] },
  calls: [internal.calls.take, internal.calls.byId],
  handler: async (ctx, event): Promise<void> => {
    const id = callOf(event.data);
    if (!id) return;
    const { outcome, name } = await ctx.runMutation(internal.calls.take, { id, userId: ctx.actor.id });
    if (outcome === "foreign") return;
    const call = await ctx.runQuery(internal.calls.byId, { id });
    if (!call) return;
    const verdict = outcome === "taken" ? "**Вы взяли вызов**" : `**Вызов уже взял коллега: ${name}**`;
    await ctx.pachca.bot.messages.updateMessage({
      path: { id: event.message_id },
      body: { message: { content: `${pageText(call, ctx.actor.id === call.backup)}\n${verdict}`, buttons: [[{ text: "Открыть график", url: ctx.app.url }]] } },
    });
  },
});
