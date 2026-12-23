import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee } from "./lib/access";

export const get = query({
  docs: "Текст инструкции и номер его правки",
  callers: { ui: true },
  db: { read: ["pages"] },
  args: { id: v.id("pages") },
  handler: async (ctx, { id }) => {
    requireEmployee(ctx);
    return ctx.db.get("pages", id);
  },
});

export const save = mutation({
  docs: "Сохраняет текст инструкции, если с тех пор, как сотрудник её открыл, никто её не менял",
  callers: { ui: true },
  db: { write: ["pages"] },
  args: { id: v.id("pages"), revision: v.number(), text: v.string() },
  handler: async (ctx, { id, revision, text }): Promise<void> => {
    const me = requireEmployee(ctx);
    const page = await ctx.db.get("pages", id);
    if (!page) throw new AppError("Этой инструкции уже нет", { code: "not_found", status: 404 });
    if (page.revision !== revision) {
      throw new AppError("Инструкцию уже поменяли. Скопируйте свой текст и откройте её заново.", { code: "changed", status: 409 });
    }
    await ctx.db.patch("pages", id, { text, editor: me.id, revision: revision + 1 });
  },
});
