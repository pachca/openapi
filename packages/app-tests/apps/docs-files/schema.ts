import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  documents: defineTable({ title: v.string(), file: v.file(), owner: v.string() })
    .index("by_owner", ["owner"])
    .index("by_file", ["file"]),
});
