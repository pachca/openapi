import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  // Теги сотрудников в Пачке, по ним отбирают на шкале. Строка на тег: списки в таблицах не хранят
  tags: defineTable({ userId: v.string(), tag: v.string() }).index("by_user", ["userId"]),
  vacations: defineTable({
    owner: v.string(),
    from: v.string(), // ГГГГ-ММ-ДД
    to: v.string(),
    kind: v.optional(v.string()), // вид из `shared/kinds.ts`, без него отпуск
    comment: v.optional(v.string()), // уходит в сообщение «Нет на месте»
    offset: v.optional(v.number()), // пояс сотрудника, как у `getTimezoneOffset()`: по нему считают начало и конец отпуска
    statusSet: v.optional(v.boolean()), // встал ли статус в Пачке, пусто пока задание не выполнилось
    job: v.optional(v.id("_scheduled")),
  }),
  // Строка на каждый месяц, который задевает отпуск: по ней запрос находит отпуска месяца
  months: defineTable({ month: v.string(), owner: v.string(), vacation: v.ref("vacations") })
    .index("by_month", ["month"])
    .index("by_owner", ["owner", "month"])
    .index("by_vacation", ["vacation"]),
});
