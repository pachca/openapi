import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { webhook } from "../_generated/server";

export const deals = webhook({
  docs: "Сделка из CRM становится задачей сотрудника",
  signature: { from: "custom", secret: "DEALS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { json: "id" },
  calls: [internal.tasks.addFromDeal],
  body: v.object({ id: v.string(), title: v.string(), owner: v.string() }),
  verify: (req) => (req.query.check ? { body: req.query.check } : undefined),
  reply: { body: "OK" },
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.tasks.addFromDeal, { title: req.body.title, owner: req.body.owner });
  },
});
