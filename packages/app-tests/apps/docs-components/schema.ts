import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  requests: defineTable({
    title: v.string(),
    reason: v.optional(v.string()),
    days: v.optional(v.number()),
    owner: v.string(),
  }),
  // Файлы заявки: в таблице поле хранит один файл, поэтому строка на файл
  attachments: defineTable({ request: v.id("requests"), file: v.file() }).index("by_request", ["request"]),
  // Настройки сотрудника, строка на каждого
  settings: defineTable({ owner: v.string(), digest: v.boolean() }).index("by_owner", ["owner"]),
  // Данные блоков «Список с фильтром» и «Таблица экраном». owner это имя: в своём приложении храните id сотрудника
  tickets: defineTable({ title: v.string(), status: v.string(), owner: v.string(), sum: v.number() }).index("by_status", ["status"]),
  invoices: defineTable({ title: v.string(), paid: v.boolean(), owner: v.string(), team: v.string(), due: v.string(), sum: v.number() })
    .index("by_title", ["title"])
    .index("by_sum", ["sum"]),
});
