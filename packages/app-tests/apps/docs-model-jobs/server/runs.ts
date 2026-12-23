import { v } from "@pachca/app-sdk/server";
import { internalMutation } from "../_generated/server";

export const spend = internalMutation({
  docs: "Прибавляет расход токенов к работе модели",
  db: { write: ["runs"] },
  args: { id: v.id("runs"), tokens: v.number() },
  handler: async (ctx, { id, tokens }): Promise<void> => {
    const run = await ctx.db.get("runs", id);
    if (run) await ctx.db.patch("runs", id, { tokens: run.tokens + tokens });
  },
});
