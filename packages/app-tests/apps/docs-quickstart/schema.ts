import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  tasks: defineTable({ text: v.string(), done: v.boolean(), owner: v.string() }).index("by_owner", ["owner"]),
});
