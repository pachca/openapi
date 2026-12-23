import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  invoices: defineTable({ company: v.string(), sum: v.number(), paid: v.boolean() }),
  reminders: defineTable({
    text: v.string(),
    at: v.number(),
    owner: v.string(),
    sent: v.boolean(),
    job: v.optional(v.id("_scheduled")),
  })
    .index("by_owner", ["owner", "at"])
    .index("by_sent", ["sent"]),
  // #region digests
  digests: defineTable({
    chatId: v.number(),
    hour: v.number(),
    timeZone: v.string(),
    job: v.optional(v.id("_scheduled")),
  }),
  // #endregion
  // #region reports
  reports: defineTable({
    owner: v.string(),
    contract: v.string(),
    external: v.optional(v.string()), // номер разбора в сервисе: этот шаг уже сделан
    stop: v.optional(v.boolean()),
    text: v.optional(v.string()),
    job: v.optional(v.id("_scheduled")),
  }).index("by_owner", ["owner", "contract"]),
  // #endregion
});
