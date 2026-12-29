import { err, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";

export const add = mutation({
  docs: "Добавляет проект",
  callers: { ui: true, api: true },
  db: { write: ["projects"] },
  args: { title: v.string(), hours: v.optional(v.number()) },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (!args.title.trim()) return err({ code: "bad_title", message: "Введите название" });
    return ctx.db.insert("projects", args);
  },
});
