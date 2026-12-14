import { AppError, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Заметки сотрудника, новые сверху, до 100",
  args: {},
  callers: { ui: true, api: true },
  db: { read: ["notes"] },
  returns: v.array(doc(schema, "notes")),
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Нужен сотрудник: откройте приложение в Пачке", { code: "unauthorized", status: 401 });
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
    if (!ctx.actor) throw new AppError("Нужен сотрудник: откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) throw new AppError("Напишите от 1 до 200 символов", { code: "bad_text" });
    return ctx.db.insert("notes", { text, owner: ctx.actor.id });
  },
});

export const update = mutation({
  docs: "Меняет текст своей заметки, от 1 до 200 символов",
  args: { id: v.id("notes"), text: v.string() },
  callers: { ui: true },
  db: { write: ["notes"] },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id);
    if (!note || note.owner !== ctx.actor?.id) throw new AppError("Этой заметки уже нет", { code: "not_found", status: 404 });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) throw new AppError("Напишите от 1 до 200 символов", { code: "bad_text" });
    await ctx.db.patch("notes", args.id, { text, editedAt: Date.now() });
  },
});

export const remove = mutation({
  docs: "Удаляет свою заметку",
  args: { id: v.id("notes") },
  callers: { ui: true },
  db: { write: ["notes"] },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id);
    if (!note || note.owner !== ctx.actor?.id) throw new AppError("Этой заметки уже нет", { code: "not_found", status: 404 });
    await ctx.db.delete("notes", args.id);
  },
});
