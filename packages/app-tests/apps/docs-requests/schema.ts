import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  approvers: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  requests: defineTable({
    author: v.string(),
    authorName: v.optional(v.string()),
    approver: v.string(),
    kind: v.string(),
    startsOn: v.string(), // ГГГГ-ММ-ДД
    endsOn: v.string(),
    comment: v.optional(v.string()),
    status: v.string(), // new, approved, rejected, canceled
    messageId: v.optional(v.number()), // сообщение бота согласующему
    undelivered: v.optional(v.boolean()),
    reminder: v.optional(v.id("_scheduled")),
  })
    .index("by_author", ["author"])
    .index("by_approver", ["approver", "status"])
    .index("by_status", ["status"]),
  digests: defineTable({ job: v.optional(v.id("_scheduled")) }), // строка есть, пока сводка включена
});
