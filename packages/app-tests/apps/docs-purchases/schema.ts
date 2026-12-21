import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  requests: defineTable({
    title: v.string(),
    sum: v.number(), // рубли
    category: v.string(), // ключ из CATEGORIES
    comment: v.optional(v.string()),
    status: v.string(), // ключ этапа из stages
    chat: v.optional(v.number()), // id чата, где обсуждают заявку: с ним в панели есть кнопка «Заявка в чате». Запишите его, когда заводите такой чат
    author: v.string(),
    comments: v.number(), // сколько комментариев: число на карточке без чтения всех комментариев
    invoice: v.optional(v.file()), // счёт или чек, его прикладывает администратор в последнем этапе
  }).index("by_status", ["status"]),
  // Этапы доски по порядку. Пока таблица пуста, действуют DEFAULT_STAGES из shared/board.ts
  stages: defineTable({ key: v.string(), name: v.string(), color: v.string(), order: v.number() }).index("by_order", ["order"]),
  comments: defineTable({ request: v.ref("requests"), author: v.string(), text: v.string() }).index("by_request", ["request"]),
});
