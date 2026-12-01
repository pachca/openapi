import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  duties: defineTable({ day: v.string(), userId: v.string() }).index("by_day", ["day"]),
});
