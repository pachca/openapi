import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  syncs: defineTable({ on: v.string() }), // десять минут, когда список сотрудников обновляли из Пачки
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
    schedule: v.optional(v.string()), // расписание, которое поставит статус в первый день
    state: v.optional(v.string()), // pending ждёт согласования, rejected отклонён, без поля согласован или согласовывать не нужно
    approver: v.optional(v.string()), // кто согласует, пока ждёт и после решения
    reason: v.optional(v.string()), // почему отклонили
  }),
  // Строка на каждый месяц, который задевает отпуск: по ней запрос находит отпуска месяца
  months: defineTable({ month: v.string(), owner: v.string(), vacation: v.ref("vacations") })
    .index("by_month", ["month"])
    .index("by_owner", ["owner", "month"])
    .index("by_vacation", ["vacation"]),
  // Правила согласования, строка одна на приложение. Без строки отпуск записывается сразу
  settings: defineTable({
    approver: v.optional(v.string()), // кто согласует отпуска
  }),
});
