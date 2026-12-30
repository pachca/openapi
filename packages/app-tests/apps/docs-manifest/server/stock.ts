import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";

export const set = mutation({
  docs: "Записывает остаток товара",
  db: { write: ["stock"] },
  args: { item: v.string(), left: v.number() },
  handler: async (ctx, args) => {
    const old = await ctx.db
      .query("stock")
      .withIndex("by_item", (q) => q.eq("item", args.item))
      .first().unwrapOr(null);
    if (old) {
      const patchResult = await ctx.db.patch("stock", old._id, { left: args.left });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("stock", args);
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});
