import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  polls: defineTable({
    question: v.string(),
    closesOn: v.string(), // последний день опроса, ГГГГ-ММ-ДД
    author: v.string(),
    remindedOn: v.optional(v.string()), // день последнего напоминания
  }),
  options: defineTable({ poll: v.ref("polls"), label: v.string() }).index("by_poll", ["poll"]),
  votes: defineTable({ poll: v.ref("polls"), option: v.ref("options"), userId: v.string() }).index("by_poll", ["poll", "userId"]),
});
