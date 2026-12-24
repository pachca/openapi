import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  rates: defineTable({ code: v.string(), rate: v.number() }).index("by_code", ["code"]),
  answers: defineTable({ owner: v.string(), question: v.string(), text: v.string(), state: v.string() }),
});
