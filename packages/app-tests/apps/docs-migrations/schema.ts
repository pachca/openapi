import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // #region tasks
  tasks: defineTable({
    owner: v.string(),
    title: v.string(),
    priority: v.optional(v.number()), // новое поле, у прежних задач его ещё нет
  })
    .index("by_owner", ["owner"])
    .index("by_priority", ["priority"]), // по нему найдутся задачи без значения
  // #endregion

  // #region notes
  notes: defineTable({
    owner: v.string(),
    text: v.optional(v.string()), // прежнее поле, было обязательным
    title: v.optional(v.string()), // новое имя
  })
    .index("by_owner", ["owner"])
    .index("by_title", ["title"]),
  // #endregion
});
