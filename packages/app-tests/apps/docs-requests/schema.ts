import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Сотрудники пространства: из них выбирают согласующих, по ним подписаны заявки и решения
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()), title: v.optional(v.string()), gone: v.optional(v.boolean()) }).index("by_user", ["userId"]),
  syncs: defineTable({ on: v.string() }), // час, когда список сотрудников обновляли из Пачки
  // Типовая заявка: что спросить у сотрудника и в каком порядке согласуют
  types: defineTable({
    title: v.string(),
    emoji: v.string(),
    hint: v.optional(v.string()), // пояснение сотруднику в списке типов
    dates: v.boolean(), // спрашивать период
    sum: v.boolean(), // спрашивать сумму
    mode: v.string(), // chain по очереди, all все сразу, any любой из них
    hidden: v.optional(v.boolean()), // сотрудники тип не видят
  }),
  // Кто согласует тип. Массива в поле нет, поэтому строка на согласующего
  approvers: defineTable({ type: v.ref("types"), userId: v.string(), order: v.number() }).index("by_type", ["type", "order"]),
  requests: defineTable({
    author: v.string(),
    type: v.optional(v.id("types")), // у своей заявки типа нет; тип можно удалить, заявка останется
    title: v.string(), // название и значок типа на день подачи
    emoji: v.string(),
    text: v.optional(v.string()),
    startsOn: v.optional(v.string()), // ГГГГ-ММ-ДД
    endsOn: v.optional(v.string()),
    sum: v.optional(v.number()), // рубли без копеек
    mode: v.string(),
    status: v.string(), // pending, approved, rejected, canceled
    closedAt: v.optional(v.number()),
  })
    .index("by_author", ["author"])
    .index("by_status", ["status"]),
  // Решение одного согласующего по одной заявке: маршрут заявки это её строки по порядку
  approvals: defineTable({
    request: v.ref("requests"),
    userId: v.string(),
    order: v.number(),
    state: v.string(), // queued ждёт очереди, waiting ждёт решения, approved, rejected, skipped не понадобилось, replaced заменён
    askedAt: v.optional(v.number()), // с какого момента ждёт решения
    comment: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    messageId: v.optional(v.number()), // сообщение бота согласующему, пока под ним кнопки
    undelivered: v.optional(v.boolean()),
  })
    .index("by_request", ["request", "order"])
    .index("by_user", ["userId", "state"])
    .index("by_state", ["state"]),
  settings: defineTable({ custom: v.boolean() }), // можно ли подать заявку без типа
  digests: defineTable({ job: v.optional(v.id("_scheduled")) }), // цепочка утренней сводки: её запускает первая заявка
});
