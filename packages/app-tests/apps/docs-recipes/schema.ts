import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // #region temp
  temp: defineTable({ key: v.string(), value: v.string(), expiresAt: v.number() })
    .index("by_key", ["key"])
    .index("by_expires", ["expiresAt"]),
  // #endregion

  // #region pages
  pages: defineTable({ text: v.string(), editor: v.string(), revision: v.number() }),
  // #endregion

  // #region locks
  tickets: defineTable({ subject: v.string(), answer: v.optional(v.string()), answeredBy: v.optional(v.string()) }),
  locks: defineTable({ key: v.string(), owner: v.string(), turn: v.number(), until: v.number() }).index("by_key", ["key"]),
  // #endregion

  // #region recounts
  orders: defineTable({
    title: v.string(),
    amount: v.number(), // сумма в валюте
    rub: v.optional(v.number()), // она же в рублях, пишет пересчёт
    recount: v.optional(v.id("recounts")), // какой пересчёт прошёл по заявке последним
  }).index("by_recount", ["recount"]),
  recounts: defineTable({
    rate: v.number(),
    count: v.number(), // сколько заявок готово
    state: v.string(), // running или done
    schedule: v.optional(v.string()), // id расписания, которое ведёт пересчёт
  }),
  // #endregion

  // #region mailings
  mailings: defineTable({
    author: v.string(),
    text: v.string(),
    revision: v.number(), // растёт при каждой правке текста и списка
    state: v.string(), // review, returned, sending или done
    decidedBy: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    schedule: v.optional(v.string()), // id расписания, которое отправляет сообщения
  })
    .index("by_author", ["author"])
    .index("by_state", ["state"]),
  recipients: defineTable({
    mailing: v.ref("mailings"),
    user: v.string(),
    state: v.string(), // waiting, sending, sent или failed
    message: v.optional(v.number()), // id отправленного сообщения в Пачке
    dropped: v.optional(v.boolean()), // убран из списка, когда ему уже отправляли
  }).index("by_state", ["mailing", "state"]),
  // #endregion
});
