import { v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

// Так делать нельзя, файл показывает ошибку: владельца называет экран, а удаление его не проверяет

export const list = query({
  args: { owner: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", args.owner))
      .take(100),
});

export const remove = mutation({
  args: { id: v.id("requests") },
  handler: (ctx, args) => ctx.db.delete("requests", args.id),
});
