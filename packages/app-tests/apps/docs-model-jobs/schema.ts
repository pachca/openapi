import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  // Каждая работа модели: кто её начал, пределы и расход за все попытки
  runs: defineTable({
    kind: v.string(), // review, digest или chat
    owner: v.string(), // сотрудник, а у ревью репозиторий
    day: v.string(),
    attempts: v.number(),
    tokens: v.number(),
    maxAttempts: v.number(),
    maxSteps: v.number(), // обращения к модели за попытку
    maxTokens: v.number(),
  }).index("by_owner", ["owner", "kind", "day"]),
  reviews: defineTable({
    pr: v.number(),
    sha: v.string(), // ревью относится к одному коммиту
    base: v.string(),
    title: v.string(),
    run: v.ref("runs"),
    state: v.string(), // working, done, failed или skipped: появился новый коммит
    job: v.optional(v.id("_scheduled")),
    url: v.optional(v.string()),
  })
    .index("by_pr", ["pr", "sha"])
    .index("by_state", ["state"]),
  questions: defineTable({
    owner: v.string(),
    place: v.number(), // чат треда или личной переписки, где идёт разговор
    text: v.string(),
    run: v.ref("runs"),
    state: v.string(), // working, draft (запрос ждёт решения), done, declined или failed
    round: v.number(), // номер запроса: решение относится к тому, который видел сотрудник
    sql: v.optional(v.string()),
    result: v.optional(v.string()),
    answer: v.optional(v.string()),
    shared: v.optional(v.boolean()), // спросивший разрешил написать ответ в тред
    message: v.optional(v.number()), // сообщение бота с виджетом
    job: v.optional(v.id("_scheduled")),
  }).index("by_place", ["place"]),
});
