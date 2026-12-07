import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  docs: "Брони переговорной с отметкой своих",
  callers: { iframe: true, api: true },
  db: { read: ["bookings"] },
  args: { room: v.string() },
  returns: v.array(v.object({ id: v.id("bookings"), slot: v.string(), mine: v.boolean() })),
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
  docs: "Бронирует переговорную на свободное время",
  callers: { iframe: true, api: true },
  db: { write: ["bookings"] },
  args: { room: v.string(), slot: v.string() },
  returns: v.id("bookings"),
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
