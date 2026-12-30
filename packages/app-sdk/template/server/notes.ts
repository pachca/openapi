import { err, ok, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Заметки сотрудника, новые сверху, до 100",
  args: {},
  callers: { ui: true, api: true },
  db: { read: ["notes"] },
  returns: v.array(doc(schema, "notes")),
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Нужен сотрудник: откройте приложение в Пачке" });
    const owner = ctx.actor.id;
    return ctx.db
      .query("notes")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .order("desc")
      .take(100);
  },
});

export const add = mutation({
  docs: "Добавляет заметку сотрудника, от 1 до 200 символов",
  args: { text: v.string().describe("Текст заметки") },
  callers: { ui: true, api: true },
  db: { write: ["notes"] },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Нужен сотрудник: откройте приложение в Пачке" });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) return err({ code: "bad_text", message: "Напишите от 1 до 200 символов" });
    return ctx.db.insert("notes", { text, owner: ctx.actor.id });
  },
});

export const update = mutation({
  docs: "Меняет текст своей заметки, от 1 до 200 символов",
  args: { id: v.id("notes"), text: v.string() },
  callers: { ui: true },
  db: { write: ["notes"] },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id).unwrapOr(null);
    if (!note || note.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Этой заметки уже нет" });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) return err({ code: "bad_text", message: "Напишите от 1 до 200 символов" });
    const patchResult = await ctx.db.patch("notes", args.id, { text, editedAt: Date.now() });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет свою заметку",
  args: { id: v.id("notes") },
  callers: { ui: true },
  db: { write: ["notes"] },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id).unwrapOr(null);
    if (!note || note.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Этой заметки уже нет" });
    const deleteResult = await ctx.db.delete("notes", args.id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});
