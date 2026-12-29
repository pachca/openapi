import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { managers } from "./audiences";
import { employee } from "./lib/access";
import { customAllowed } from "./requests";

export const get = query({
  docs: "Общие настройки заявок: можно ли подать свою, без типа",
  callers: { ui: true },
  db: { read: ["settings"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    return ok({ custom: await customAllowed(ctx) });
  },
});

/** Строка настроек одна на приложение: первая правка её создаёт, следующие меняют. */
export const setCustom = mutation({
  docs: "Разрешает или запрещает заявки без типа",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["settings"] },
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const settings = await ctx.db.query("settings").first().unwrapOr(null);
    if (settings) {
      const patchResult = await ctx.db.patch("settings", settings._id, { custom: on });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("settings", { custom: on });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});
