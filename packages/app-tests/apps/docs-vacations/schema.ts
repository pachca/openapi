import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  vacations: defineTable({
    owner: v.string(),
    from: v.string(), // ГГГГ-ММ-ДД
    to: v.string(),
  }),
  // Строка на каждый месяц, который задевает отпуск: по ней запрос находит отпуска месяца
  months: defineTable({ month: v.string(), owner: v.string(), vacation: v.ref("vacations") })
    .index("by_month", ["month"])
    .index("by_owner", ["owner", "month"])
    .index("by_vacation", ["vacation"]),
});
