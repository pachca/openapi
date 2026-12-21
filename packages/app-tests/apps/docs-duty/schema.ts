import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  // Команда дежурит по очереди: в одно время у неё один дежурный. Смены по часам делят день, дежурство без часов занимает его целиком
  teams: defineTable({ name: v.string() }), // накануне дежурства бот напоминает дежурному в любой команде
  // Кто в команде. Массива в поле нет, поэтому строка на сотрудника
  members: defineTable({ team: v.ref("teams"), userId: v.string() })
    .index("by_team", ["team"])
    .index("by_user", ["userId"]),
  shifts: defineTable({
    team: v.ref("teams"),
    userId: v.string(), // дежурный
    backup: v.optional(v.string()), // резервный: ему уходит вызов, если дежурный не ответил
    from: v.string(), // ГГГГ-ММ-ДД
    to: v.string(),
    start: v.optional(v.string()), // ЧЧ:ММ: смена в каждый из дней с этого часа. Без start и end дежурство на весь день
    end: v.optional(v.string()), // ЧЧ:ММ, «00:00» это полночь в конце дня
    month: v.string(), // ГГГГ-ММ первого дня: по нему запрос находит дежурства месяца
  })
    .index("by_team", ["team", "month"])
    .index("by_user", ["userId", "month"]),
  // Просьба о замене. Взятая остаётся в истории дежурства
  swaps: defineTable({
    shift: v.ref("shifts"),
    team: v.ref("teams"),
    from: v.string(), // кто просит
    reason: v.optional(v.string()),
    state: v.string(), // open ждёт, taken взяли, canceled отозвали
    takenBy: v.optional(v.string()),
    closedAt: v.optional(v.number()),
  })
    .index("by_shift", ["shift"])
    .index("by_team", ["team", "state"]),
  // Вызов дежурного: кто позвал, зачем и чем кончилось
  calls: defineTable({
    team: v.ref("teams"),
    by: v.string(),
    reason: v.string(),
    duty: v.string(),
    backup: v.optional(v.string()),
    state: v.string(), // waiting ждёт дежурного, escalated ушёл резерву, taken взяли
    takenBy: v.optional(v.string()),
    takenAt: v.optional(v.number()),
    escalatedAt: v.optional(v.number()),
    job: v.optional(v.id("_scheduled")), // передача резерву через 15 минут
  }).index("by_team", ["team"]),
  reminders: defineTable({ job: v.optional(v.id("_scheduled")) }), // строка есть, пока идут напоминания
});
