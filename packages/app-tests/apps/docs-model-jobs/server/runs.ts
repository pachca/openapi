import { v } from "@pachca/app-sdk/server";
import { internalMutation } from "../_generated/server";

export const spend = internalMutation({
  docs: "Прибавляет расход токенов к работе модели и запоминает последнюю ошибку инструмента",
  db: { write: ["runs"] },
  args: { id: v.id("runs"), tokens: v.number(), problem: v.optional(v.string()) },
  handler: async (ctx, { id, tokens, problem }): Promise<void> => {
    const run = await ctx.db.get("runs", id);
    if (run) await ctx.db.patch("runs", id, { tokens: run.tokens + tokens, problem });
  },
});
