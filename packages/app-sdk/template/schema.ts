import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // editedAt ставит правка текста, у новой заметки его нет
  notes: defineTable({ text: v.string(), owner: v.string(), editedAt: v.optional(v.number()) }).index("by_owner", ["owner"]),
});
