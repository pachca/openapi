import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Сотрудники пространства: из них выбирают исполнителя, по ним подписаны задачи и комментарии
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  syncs: defineTable({ on: v.string() }), // десять минут, когда список сотрудников обновляли из Пачки
  tasks: defineTable({
    number: v.number(), // номер для людей: #142
    title: v.string(),
    text: v.optional(v.string()),
    status: v.string(), // ключ из COLUMNS
    project: v.string(), // ключ из PROJECTS
    urgent: v.boolean(),
    dueOn: v.optional(v.string()), // срок, ГГГГ-ММ-ДД
    assignee: v.optional(v.string()),
    author: v.string(),
    doneOn: v.optional(v.string()), // день, когда задачу перенесли в «Готово»: уходит в экспорт
    // Счётчики для карточки доски, чтобы доска не читала пункты и комментарии каждой задачи
    checks: v.number(),
    checked: v.number(),
    comments: v.number(),
  })
    .index("by_status", ["status"]),
  // Пункт чек-листа. Массива в поле нет, поэтому строка на пункт
  checks: defineTable({ task: v.ref("tasks"), text: v.string(), done: v.boolean(), order: v.number() }).index("by_task", ["task", "order"]),
  comments: defineTable({ task: v.ref("tasks"), author: v.string(), text: v.string() }).index("by_task", ["task"]),
});
