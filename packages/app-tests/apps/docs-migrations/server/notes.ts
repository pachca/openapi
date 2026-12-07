import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  docs: "Заметки сотрудника, новые сверху, до 100",
  callers: { iframe: true, api: true },
  db: { read: ["notes"] },
  args: {},
  returns: v.array(v.object({ id: v.id("notes"), title: v.string() })),
  handler: async (ctx) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_owner", (q) => q.eq("owner", me))
      .order("desc")
      .take(100);
    return notes.map((note) => ({ id: note._id, title: note.title ?? note.text ?? "" }));
  },
});

export const edit = mutation({
  docs: "Меняет заголовок своей заметки",
  callers: { iframe: true },
  db: { write: ["notes"] },
  args: { id: v.id("notes"), title: v.string() },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id);
    if (!note || note.owner !== ctx.actor?.id) throw new AppError("Заметка не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("notes", args.id, { title: args.title, text: null }); // прежнее поле очищаем сразу: перенос такую заметку не возьмёт
  },
});
