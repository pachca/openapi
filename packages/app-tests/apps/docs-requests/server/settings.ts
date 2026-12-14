import { v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { admin, employee } from "./lib/access";
import { customAllowed } from "./requests";

export const get = query({
  docs: "Общие настройки заявок: можно ли подать свою, без типа",
  callers: { ui: true },
  db: { read: ["settings"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    return { custom: await customAllowed(ctx) };
  },
});

/** Строка настроек одна на приложение: первая правка её создаёт, следующие меняют. */
export const setCustom = mutation({
  docs: "Разрешает или запрещает заявки без типа. Меняет администратор",
  callers: { ui: true },
  db: { write: ["settings"] },
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<void> => {
    admin(ctx.actor);
    const settings = await ctx.db.query("settings").first();
    if (settings) await ctx.db.patch("settings", settings._id, { custom: on });
    else await ctx.db.insert("settings", { custom: on });
  },
});
