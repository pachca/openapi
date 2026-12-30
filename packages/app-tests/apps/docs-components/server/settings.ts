import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";

const mine = (ctx: Ctx<{ db: { read: ["settings"] } }>, owner: string) =>
  ctx.db
    .query("settings")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .first().unwrapOr(null);

export const get = query({
  docs: "Личные настройки сотрудника: присылать ли сводку",
  callers: { ui: true },
  db: { read: ["settings"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const settings = await mine(ctx, id);
    return ok({ digest: settings?.digest ?? true });
  },
});

export const setDigest = mutation({
  docs: "Включает или выключает сотруднику сводку",
  callers: { ui: true },
  db: { write: ["settings"] },
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const settings = await mine(ctx, id);
    if (settings) {
      const patchResult = await ctx.db.patch("settings", settings._id, { digest: on });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("settings", { owner: id, digest: on });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});
