import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  requests: defineTable({
    title: v.string(),
    sum: v.number(), // рубли
    category: v.string(), // ключ из CATEGORIES
    status: v.string(), // ключ из COLUMNS
    author: v.string(),
  })
    .index("by_status", ["status"])
    .index("by_author", ["author", "status"]),
});
