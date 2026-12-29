import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, webhook } from "../_generated/server";

export const addFromHook = mutation({
  docs: "Сохраняет заметку, пришедшую вебхуком или из чата",
  db: { write: ["notes"] },
  args: { owner: v.string(), text: v.string() },
  handler: async (ctx, args) => {
    const insertResult = await ctx.db.insert("notes", { text: args.text, owner: args.owner });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const incoming = webhook({
  docs: "Принимает заметку от внешнего сервиса (POST /_hooks/incoming с подписью)",
  signature: { from: "custom", secret: "INCOMING_SECRET", header: "X-Signature", value: "{hex}" },
  calls: [internal.hooks.addFromHook],
  body: v.object({ owner: v.string(), text: v.string() }),
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.hooks.addFromHook, { owner: req.body.owner, text: req.body.text.slice(0, 200) });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});
