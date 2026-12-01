import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  args: { room: v.string() },
  handler: async (ctx, args) => {
    const actor = ctx.actor;
    if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_slot", (q) => q.eq("room", args.room))
      .take(200);
    return bookings.map((b) => ({ id: b._id, slot: b.slot, mine: b.owner === actor.id }));
  },
});

export const book = mutation({
  args: { room: v.string(), slot: v.string() },
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const taken = await ctx.db
      .query("bookings")
      .withIndex("by_slot", (q) => q.eq("room", args.room).eq("slot", args.slot))
      .first();
    if (taken) throw new AppError("Это время уже занято", { code: "slot_taken", status: 409 });
    return ctx.db.insert("bookings", { ...args, owner: ctx.actor.id });
  },
});
