import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()) }).index("by_user", ["userId"]),
  syncs: defineTable({ on: v.string() }), // час, когда список сотрудников сверяли с Пачкой
  templates: defineTable({ title: v.string() }),
  steps: defineTable({
    template: v.ref("templates"),
    stage: v.string(), // ключ из STAGES
    order: v.number(),
    title: v.string(),
    minutes: v.number(),
    text: v.string(), // описание в Markdown, ссылки на материалы прямо в нём
  }).index("by_template", ["template", "order"]),
  materials: defineTable({ title: v.string(), kind: v.string(), url: v.string(), note: v.optional(v.string()) }), // kind: ключ из KINDS
  newcomers: defineTable({
    userId: v.string(),
    mentor: v.string(),
    startsOn: v.string(), // день выхода, ГГГГ-ММ-ДД
    template: v.string(), // название шаблона, по которому собран план
    welcome: v.optional(v.string()), // расписание приветствия в день выхода: по другому расписанию бот не поздоровается
    finished: v.optional(v.string()), // этапы, о которых бот уже написал наставнику, через запятую
  })
    .index("by_user", ["userId"])
    .index("by_mentor", ["mentor"]),
  // Шаги плана копируются из шаблона: правка шаблона не меняет планы, которые уже идут
  tasks: defineTable({
    newcomer: v.ref("newcomers"),
    stage: v.string(),
    order: v.number(),
    title: v.string(),
    minutes: v.number(),
    text: v.string(),
    done: v.boolean(),
    doneBy: v.optional(v.string()),
  }).index("by_newcomer", ["newcomer", "order"]),
});
