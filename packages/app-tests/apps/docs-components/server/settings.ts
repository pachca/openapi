import { v, type QueryCtx } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import type schema from "../schema";
import { employee } from "./lib/access";

const mine = (ctx: Pick<QueryCtx<typeof schema>, "db">, owner: string) =>
  ctx.db
    .query("settings")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .first();

export const get = query({
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    const settings = await mine(ctx, id);
    return { digest: settings?.digest ?? true };
  },
});

export const setDigest = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<void> => {
    const { id } = employee(ctx.actor);
    const settings = await mine(ctx, id);
    if (settings) await ctx.db.patch("settings", settings._id, { digest: on });
    else await ctx.db.insert("settings", { owner: id, digest: on });
  },
});
