import { err, ok, v } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { pollBlocks } from "../shared/card";

/**
 * Опрос в сообщении чата. Функция выполняется для каждого, кто смотрит: чужой опрос ей не отдаст `polls.get`, а голос, итоги и
 * имена у каждого свои. Имена и аватары по `userId` подставит Пачка.
 */
export const poll = widget({
  docs: "Опрос в сообщении: варианты, ваш голос и итоги, если их уже можно видеть",
  calls: [api.polls.get, api.polls.vote],
  args: { id: v.id("polls") },
  handler: async (ctx, { id }) => {
    const pollResult = await ctx.runQuery(api.polls.get, { id });
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    return ok({ blocks: pollBlocks(id, poll) });
  },
});
