import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";

export const accepted = job({
  docs: "Пишет автору, что его идею приняли",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.ideas.byId],
  args: { id: v.id("ideas") },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const ideaResult = await ctx.runQuery(internal.ideas.byId, { id: args.id });
    if (ideaResult.isErr()) return err(ideaResult.error);
    const idea = ideaResult.value;
    if (!idea) return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: { entityType: "user", entityId: Number(idea.author), content: `Вашу идею приняли: ${idea.text}\n${ctx.app.url}` },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
