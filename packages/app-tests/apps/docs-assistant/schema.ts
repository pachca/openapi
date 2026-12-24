import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Заявки ведёт остальное приложение, помощник их только читает
  requests: defineTable({
    owner: v.string(),
    title: v.string(),
    status: v.string(), // open или closed
    assignee: v.number(), // исполнитель: кому писать о заявке
    assigneeName: v.string(), // его имя: сотрудник видит, кому отправляет
  }).index("by_owner", ["owner", "status"]),
  runs: defineTable({
    owner: v.string(),
    day: v.string(),
    question: v.string(),
    text: v.string(), // ответ прибавляется по мере работы
    tokens: v.number(),
    attempts: v.number(), // повтор тратит дневной предел так же, как вопрос
    maxSteps: v.number(), // пределы этого ответа: обращения к модели и токены
    maxTokens: v.number(),
    end: v.optional(v.string()), // done, limit (неполный), stopped или failed, пусто: готовится или прервался
    stop: v.optional(v.boolean()), // сотрудник нажал «Остановить»
    problem: v.optional(v.string()), // последняя ошибка инструмента: модель видит только короткий отказ
    schedule: v.optional(v.id("_schedules")), // запуск ответа от имени сотрудника
  }).index("by_owner", ["owner", "day"]),
  drafts: defineTable({
    run: v.ref("runs"),
    request: v.ref("requests"),
    text: v.string(),
    assignee: v.number(), // исполнитель, для которого писали текст, а после решения тот, кому разрешили отправить
    assigneeName: v.string(),
    state: v.string(), // waiting, declined, approved, sending, sent, failed или unknown
    job: v.optional(v.id("_scheduled")), // отправка
    message: v.optional(v.number()),
  }).index("by_run", ["run", "request"]),
});
