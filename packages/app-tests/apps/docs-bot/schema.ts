import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  ideas: defineTable({
    text: v.string(),
    area: v.string(),
    author: v.string(),
    status: v.string(),
    messageId: v.optional(v.number()), // сообщение бота с кнопкой «Поддержать»
  }).index("by_message", ["messageId"]),
  votes: defineTable({ idea: v.ref("ideas"), userId: v.string() }).index("by_idea", ["idea", "userId"]),
});
