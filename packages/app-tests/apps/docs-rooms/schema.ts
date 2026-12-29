import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  syncs: defineTable({ on: v.string() }), // час, когда список сотрудников сверяли с Пачкой
  offices: defineTable({
    name: v.string(), // «Москва · 3 этаж»
    offset: v.number(), // пояс офиса в минутах от UTC, Москва 180: по нему бот напоминает о встрече
  }),
  rooms: defineTable({ office: v.ref("offices"), name: v.string(), seats: v.number(), screen: v.boolean(), video: v.boolean() }).index("by_office", ["office"]),
  // Время брони по часам офиса, без пояса: так его показывает календарь
  bookings: defineTable({
    room: v.ref("rooms"),
    date: v.string(), // ГГГГ-ММ-ДД
    start: v.string(), // ЧЧ:ММ
    end: v.string(),
    title: v.string(),
    author: v.string(),
    reminder: v.optional(v.string()), // расписание, которое напомнит за 10 минут до начала: по другому бот не пишет
  })
    .index("by_room", ["room", "date"])
    .index("by_author", ["author", "date"]),
  // Участник брони, строка на сотрудника: списки в таблицах не хранят. Дата повторена, чтобы найти ближайшие встречи сотрудника
  guests: defineTable({ booking: v.ref("bookings"), userId: v.string(), date: v.string() })
    .index("by_booking", ["booking"])
    .index("by_user", ["userId", "date"]),
});
