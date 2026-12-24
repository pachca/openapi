import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Одна запись на день: по ней видно, что день уже загружен
  sales: defineTable({ day: v.string(), month: v.string(), deals: v.number(), total: v.number() })
    .index("by_day", ["day"])
    .index("by_month", ["month"]),
});
