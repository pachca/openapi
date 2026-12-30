import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

export const list = query({
  docs: "Брони переговорной с отметкой своих",
  callers: { ui: true, api: true },
  db: { read: ["bookings"] },
  args: { room: v.string() },
  returns: v.array(v.object({ id: v.id("bookings"), slot: v.string(), mine: v.boolean() })),
  handler: async (ctx, args) => {
    const actor = ctx.actor;
    if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_slot", (q) => q.eq("room", args.room))
      .take(200).unwrapOr([]);
    return ok(bookings.map((b) => ({ id: b._id, slot: b.slot, mine: b.owner === actor.id })));
  },
});

export const book = mutation({
  docs: "Бронирует переговорную на свободное время",
  callers: { ui: true, api: true },
  db: { write: ["bookings"] },
  args: { room: v.string(), slot: v.string() },
  returns: v.id("bookings"),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const taken = await ctx.db
      .query("bookings")
      .withIndex("by_slot", (q) => q.eq("room", args.room).eq("slot", args.slot))
      .first().unwrapOr(null);
    if (taken) return err({ code: "slot_taken", status: 409, message: "Это время уже занято" });
    return ctx.db.insert("bookings", { ...args, owner: ctx.actor.id });
  },
});
