import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  ideas: defineTable({ text: v.string(), author: v.string(), votes: v.number() }).index("by_votes", ["votes"]),
  // Один голос сотрудника за идею. Число голосов лежит в самой идее, его меняет та же мутация.
  // Ссылка v.id, а не v.ref: идею удаляют сразу, а её голоса потом, порциями
  votes: defineTable({ idea: v.id("ideas"), userId: v.string() })
    .index("by_idea", ["idea", "userId"])
    .index("by_user", ["userId"]),
});
