import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  orders: defineTable({ number: v.string(), status: v.string() }).index("by_number", ["number"]),
  stock: defineTable({ item: v.string(), left: v.number() }).index("by_item", ["item"]),
});
