import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  docs: "Заметки сотрудника, новые сверху, до 100",
  callers: { ui: true, api: true },
  db: { read: ["notes"] },
  args: {},
  returns: v.array(v.object({ id: v.id("notes"), title: v.string() })),
  handler: async (ctx) => {
    const me = ctx.actor?.id;
    if (!me) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_owner", (q) => q.eq("owner", me))
      .order("desc")
      .take(100).unwrapOr([]);
    return ok(notes.map((note) => ({ id: note._id, title: note.title ?? note.text ?? "" })));
  },
});

export const edit = mutation({
  docs: "Меняет заголовок своей заметки",
  callers: { ui: true },
  db: { write: ["notes"] },
  args: { id: v.id("notes"), title: v.string() },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("notes", args.id).unwrapOr(null);
    if (!note || note.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Заметка не найдена" });
    const patchResult = await ctx.db.patch("notes", args.id, { title: args.title, text: null });
    if (patchResult.isErr()) return err(patchResult.error); // прежнее поле очищаем сразу: перенос такую заметку не возьмёт
    return ok();
  },
});
