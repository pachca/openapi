import { v } from "@pachca/app-sdk/server";
import { internalMutation } from "../_generated/server";

export const set = internalMutation({
  docs: "Записывает остаток товара",
  db: { write: ["stock"] },
  args: { item: v.string(), left: v.number() },
  handler: async (ctx, args) => {
    const old = await ctx.db
      .query("stock")
      .withIndex("by_item", (q) => q.eq("item", args.item))
      .first();
    if (old) await ctx.db.patch("stock", old._id, { left: args.left });
    else await ctx.db.insert("stock", args);
  },
});
