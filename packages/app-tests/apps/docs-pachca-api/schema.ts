import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  employees: defineTable({
    user: v.string(),
    name: v.string(),
    title: v.optional(v.string()),
    department: v.optional(v.string()),
  }).index("by_user", ["user"]),
  files: defineTable({ file: v.file(), name: v.string(), owner: v.string() }).index("by_owner", ["owner"]),
});
