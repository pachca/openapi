import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  deals: defineTable({
    company: v.string(),
    contact: v.string(), // контактное лицо
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    sum: v.number(), // рубли
    stage: v.string(), // ключ из STAGES
    owner: v.string(), // id ответственного
    step: v.optional(v.string()), // следующий шаг
    stepOn: v.optional(v.string()), // его дата, ГГГГ-ММ-ДД
    notes: v.optional(v.string()),
    reason: v.optional(v.string()), // причина отказа
    wonOn: v.optional(v.string()), // день, когда сделку выиграли: по нему сумма за месяц
    comments: v.number(), // число на карточке доски
  })
    .index("by_stage", ["stage"])
    .index("by_won", ["wonOn"]),
  comments: defineTable({ deal: v.ref("deals"), author: v.string(), text: v.string() }).index("by_deal", ["deal"]),
  // Кто и когда менял этап, сумму и ответственного
  history: defineTable({ deal: v.ref("deals"), author: v.string(), field: v.string(), from: v.optional(v.string()), to: v.optional(v.string()) }).index("by_deal", ["deal"]),
  digests: defineTable({ job: v.optional(v.id("_scheduled")) }), // цепочка утренних напоминаний: её запускает первая сделка
});
