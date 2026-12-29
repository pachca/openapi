import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  invoices: defineTable({ company: v.string(), sum: v.number(), paid: v.boolean() }),
  reports: defineTable({ month: v.string(), total: v.number() }),
  reminders: defineTable({
    text: v.string(),
    at: v.number(),
    owner: v.string(),
    sent: v.boolean(),
    schedule: v.optional(v.string()), // id расписания, по нему задание узнаёт, что напоминание не перенесли
  })
    .index("by_owner", ["owner", "at"])
    .index("by_sent", ["sent"]),
  // #region digests
  digests: defineTable({
    chatId: v.number(),
    hour: v.number(),
    timeZone: v.string(),
    nextAt: v.number(), // срок следующей сводки: расписание из кода сверяется с ним
  }),
  // #endregion
  // #region posts
  posts: defineTable({
    message: v.number(), // id сообщения в Пачке
    sentAt: v.number(),
    checkedAt: v.number(), // когда проверяли последний раз, у нового 0
    fresh: v.boolean(), // младше недели, ещё проверяем
    readers: v.number(),
    reactions: v.number(),
  }).index("by_checked", ["fresh", "checkedAt"]),
  // #endregion
});
