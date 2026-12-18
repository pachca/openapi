import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  projects: defineTable({ title: v.string(), hours: v.optional(v.number()) }),
  tasks: defineTable({
    project: v.ref("projects"),
    title: v.string(),
    owner: v.string(),
    done: v.boolean(),
    hours: v.optional(v.number()),
    file: v.optional(v.file()),
  }).index("by_owner", ["owner", "project", "done"]),
  glasses: defineTable({ owner: v.string(), count: v.number() }).index("by_owner", ["owner"]),
});
