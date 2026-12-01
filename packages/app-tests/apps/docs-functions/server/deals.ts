import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { webhook } from "../_generated/server";

export const deals = webhook({
  body: v.object({ id: v.string(), title: v.string(), owner: v.string() }),
  verify: (req) => (req.query.check ? { body: req.query.check } : undefined),
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.tasks.addFromDeal, { title: req.body.title, owner: req.body.owner });
  },
});
