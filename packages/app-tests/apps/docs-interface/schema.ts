import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  requests: defineTable({
    title: v.string(),
    done: v.boolean(),
    owner: v.string(),
    order: v.optional(v.id("_scheduled")), // номер задания, которое отправляет заказ
  }).index("by_owner", ["owner"]),
});
