import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  requests: defineTable({
    owner: v.string(), // id сотрудника из ctx.actor.id
    text: v.string(),
    status: v.string(), // new или approved
  })
    .index("by_owner", ["owner"])
    .index("by_status", ["status"]),

  // Роли внутри приложения: строка есть только у тех, кому роль выдали
  members: defineTable({ user: v.string(), role: v.string() }).index("by_user", ["user"]),
});
