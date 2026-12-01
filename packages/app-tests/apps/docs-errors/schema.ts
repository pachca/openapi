import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  bookings: defineTable({ room: v.string(), slot: v.string(), owner: v.string() }).index("by_slot", ["room", "slot"]),
});
