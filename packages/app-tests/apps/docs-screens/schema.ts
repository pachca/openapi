import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  items: defineTable({
    title: v.string(),
    status: v.string(), // ключ из STATUSES
    sum: v.number(),
    dueOn: v.optional(v.string()), // ГГГГ-ММ-ДД
    file: v.optional(v.file()),
    owner: v.string(),
  })
    .index("by_status", ["status"])
    .index("by_file", ["file"]),
  settings: defineTable({ notify: v.boolean() }), // одна строка на приложение
  watchers: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
});
