import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  requests: defineTable({
    title: v.string(),
    sum: v.number(), // рубли
    category: v.string(), // ключ из CATEGORIES
    comment: v.optional(v.string()),
    status: v.string(), // ключ из COLUMNS
    chat: v.optional(v.number()), // id чата, где обсуждают заявку: с ним в панели есть кнопка «Заявка в чате». Запишите его, когда заводите такой чат
    author: v.string(),
  }).index("by_status", ["status"]),
});
