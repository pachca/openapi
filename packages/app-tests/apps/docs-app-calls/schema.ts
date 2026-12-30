import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  reports: defineTable({ month: v.string(), total: v.number(), previous: v.number(), owner: v.string() }).index("by_owner", ["owner", "month"]),
});
