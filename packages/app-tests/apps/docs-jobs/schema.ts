import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  invoices: defineTable({ company: v.string(), sum: v.number(), paid: v.boolean() }),
  reminders: defineTable({
    text: v.string(),
    at: v.number(),
    owner: v.string(),
    sent: v.boolean(),
    schedule: v.optional(v.string()), // id расписания, по нему отправку отменяют
  })
    .index("by_owner", ["owner", "at"])
    .index("by_sent", ["sent"]),
  // #region digests
  digests: defineTable({
    chatId: v.number(),
    hour: v.number(),
    timeZone: v.string(),
    schedule: v.optional(v.string()),
  }),
  // #endregion
});
