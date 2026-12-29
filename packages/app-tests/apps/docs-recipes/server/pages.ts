import { err, type Result, type AppFailure, ok, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee } from "./lib/access";

export const get = query({
  docs: "Текст инструкции и номер его правки",
  callers: { ui: true },
  db: { read: ["pages"] },
  args: { id: v.id("pages") },
  handler: async (ctx, { id }) => {
    const requireEmployeeResult = requireEmployee(ctx);
    if (requireEmployeeResult.isErr()) return err(requireEmployeeResult.error);
    return ctx.db.get("pages", id);
  },
});

export const save = mutation({
  docs: "Сохраняет текст инструкции, если с тех пор, как сотрудник её открыл, никто её не менял",
  callers: { ui: true },
  db: { write: ["pages"] },
  args: { id: v.id("pages"), revision: v.number(), text: v.string() },
  handler: async (ctx, { id, revision, text }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const page = await ctx.db.get("pages", id).unwrapOr(null);
    if (!page) return err({ code: "not_found", status: 404, message: "Этой инструкции уже нет" });
    if (page.revision !== revision) {
      return err({ code: "changed", status: 409, message: "Инструкцию уже поменяли. Скопируйте свой текст и откройте её заново." });
    }
    const patchResult = await ctx.db.patch("pages", id, { text, editor: me.id, revision: revision + 1 });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});
