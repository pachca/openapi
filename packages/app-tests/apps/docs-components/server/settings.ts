import { v } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";

const mine = (ctx: Ctx<{ db: { read: ["settings"] } }>, owner: string) =>
  ctx.db
    .query("settings")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .first();

export const get = query({
  docs: "Личные настройки сотрудника: присылать ли сводку",
  callers: { iframe: true },
  who: { roles: ["owner", "admin", "user"] },
  db: { read: ["settings"] },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    const settings = await mine(ctx, id);
    return { digest: settings?.digest ?? true };
  },
});

export const setDigest = mutation({
  docs: "Включает или выключает сотруднику сводку",
  callers: { iframe: true },
  who: { roles: ["owner", "admin", "user"] },
  db: { write: ["settings"] },
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<void> => {
    const { id } = employee(ctx.actor);
    const settings = await mine(ctx, id);
    if (settings) await ctx.db.patch("settings", settings._id, { digest: on });
    else await ctx.db.insert("settings", { owner: id, digest: on });
  },
});
