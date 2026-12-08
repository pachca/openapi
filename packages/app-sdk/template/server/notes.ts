import { AppError, doc, v } from "@pachca/app-sdk/server";
import { job, mutation, query } from "../_generated/server";
import schema from "../schema";

export const list = query({
  docs: "Заметки сотрудника, новые сверху, до 100",
  args: {},
  callers: { iframe: true, api: true },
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

export const get = query({
  docs: "Одна заметка сотрудника, чужая не видна",
  args: { id: v.id("notes") },
  callers: { iframe: true, api: true },
  db: { read: ["notes"] },
  returns: v.union(doc(schema, "notes"), v.null()),
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id);
    return note && note.owner === ctx.actor?.id ? note : null;
  },
});

export const add = mutation({
  docs: "Добавляет заметку сотрудника, от 1 до 200 символов",
  args: { text: v.string().describe("Текст заметки") },
  callers: { iframe: true, api: true },
  db: { write: ["notes"] },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Нужен сотрудник: откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const text = args.text.trim();
    if (text.length < 1 || text.length > 200) throw new AppError("Напишите от 1 до 200 символов", { code: "bad_text" });
    return ctx.db.insert("notes", { text, owner: ctx.actor.id });
  },
});

export const remove = mutation({
  docs: "Удаляет свою заметку",
  args: { id: v.id("notes") },
  callers: { iframe: true },
  db: { write: ["notes"] },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id);
    if (!note || note.owner !== ctx.actor?.id) throw new AppError("Этой заметки уже нет", { code: "not_found", status: 404 });
    await ctx.db.delete("notes", args.id);
  },
});

export const send = job({
  docs: "Отправляет заметку во внешний сервис и считает слова (пример задания)",
  args: { text: v.string() },
  callers: { iframe: true },
  returns: v.object({ words: v.number() }),
  handler: async (_ctx, args) => {
    await new Promise((r) => setTimeout(r, 1500));
    if (!args.text.trim()) throw new AppError("Пустую заметку не отправить", { code: "empty" });
    return { words: args.text.trim().split(/\s+/).length };
  },
});
