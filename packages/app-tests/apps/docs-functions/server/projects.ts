import { AppError, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";

export const add = mutation({
  docs: "Добавляет проект",
  callers: { iframe: true, api: true },
  db: { write: ["projects"] },
  args: { title: v.string(), hours: v.optional(v.number()) },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!args.title.trim()) throw new AppError("Введите название", { code: "bad_title" });
    return ctx.db.insert("projects", args);
  },
});
