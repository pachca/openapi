import { v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

// Так делать нельзя, файл показывает ошибку: владельца называет экран, а удаление его не проверяет

export const list = query({
  docs: "Заявки сотрудника, которого назвал экран",
  callers: { iframe: true },
  db: { read: ["requests"] },
  args: { owner: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", args.owner))
      .take(100),
});

export const remove = mutation({
  docs: "Удаляет любую заявку по id",
  callers: { iframe: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  handler: (ctx, args) => ctx.db.delete("requests", args.id),
});
