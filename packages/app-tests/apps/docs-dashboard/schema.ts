import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Сотрудники пространства: по id исполнителя из файла сводка показывает его фото
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  // Загруженный файл. Строки приходят порциями: пока не пришла последняя, ready нет и сводка файл не показывает
  uploads: defineTable({
    name: v.string(), // имя файла
    owner: v.string(),
    rows: v.number(), // сколько строк в файле
    saved: v.number(), // сколько уже записано
    last: v.optional(v.string()), // последний день в данных: по него считаются периоды сводки
    ready: v.optional(v.boolean()),
    removing: v.optional(v.boolean()), // удаляется порциями, в списке его уже нет
  }),
  // Задача из файла как её выгрузили: названия, а не ключи, имя исполнителя и его id в Пачке
  rows: defineTable({
    upload: v.ref("uploads"),
    title: v.string(),
    project: v.optional(v.string()),
    status: v.string(),
    urgent: v.boolean(),
    dueOn: v.optional(v.string()), // ГГГГ-ММ-ДД
    person: v.optional(v.string()),
    personId: v.optional(v.string()),
    createdOn: v.string(),
    doneOn: v.optional(v.string()), // есть у завершённых
  }).index("by_upload", ["upload"]),
});
