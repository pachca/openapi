import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

/** Статус задачи. Описание одно на таблицу и функции. */
export const status = v.union(v.literal("new"), v.literal("doing"), v.literal("done"));

export default defineSchema({
  projects: defineTable({ title: v.string(), owner: v.string() }).index("by_owner", ["owner"]),

  tasks: defineTable({
    project: v.ref("projects"), // ссылка на документ другой таблицы
    text: v.string(),
    status,
    due: v.optional(v.string()), // срок строкой ГГГГ-ММ-ДД, может не быть
  })
    .index("by_project", ["project"])
    .index("by_status", ["project", "status", "due"]),

  // Приём «Период по месяцам»
  vacations: defineTable({ owner: v.string(), from: v.string(), to: v.string() }),
  vacationMonths: defineTable({ month: v.string(), owner: v.string(), vacation: v.ref("vacations") })
    .index("by_month", ["month"])
    .index("by_owner", ["owner", "month"])
    .index("by_vacation", ["vacation"]),

  // Приём «Счётчик»
  counters: defineTable({ key: v.string(), value: v.number() }).index("by_key", ["key"]),

  // Приём «Обратный отсчёт»
  rounds: defineTable({ endsAt: v.number(), answers: v.number(), done: v.boolean() }),

  // Приём «Справочник сотрудников»
  employees: defineTable({
    user: v.string(),
    name: v.string(),
    title: v.optional(v.string()),
    department: v.optional(v.string()),
  })
    .index("by_user", ["user"])
    .index("by_name", ["name"]),
});
