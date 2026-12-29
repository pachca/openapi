import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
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
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const id = callOf(event.data);
    if (!id) return ok();
    const runMutationResult = await ctx.runMutation(internal.calls.take, { id, userId: ctx.actor.id });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    const { outcome, name } = runMutationResult.value;
    if (outcome === "foreign") return ok();
    const callResult = await ctx.runQuery(internal.calls.byId, { id });
    if (callResult.isErr()) return err(callResult.error);
    const call = callResult.value;
    if (!call) return ok();
    const verdict = outcome === "taken" ? "**Вы взяли вызов**" : `**Вызов уже взял коллега: ${name}**`;
    const updateMessageResult = await ctx.pachca.bot.messages.updateMessage({
      path: { id: event.message_id },
      body: { message: { content: `${pageText(call, ctx.actor.id === call.backup)}\n${verdict}`, buttons: [[{ text: "Открыть график", url: ctx.app.url }]] } },
    });
    if (updateMessageResult.isErr()) return err(updateMessageResult.error);
    return ok();
  },
});
