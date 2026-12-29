import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string(), photo: v.optional(v.string()), tags: v.optional(v.string()) }).index("by_user", ["userId"]), // теги сотрудника в Пачке, по одному в строке: по ним видно, как голосовали группы
  syncs: defineTable({ on: v.string() }), // час, когда список сотрудников сверяли с Пачкой
  polls: defineTable({
    question: v.string(),
    description: v.optional(v.string()),
    explanation: v.optional(v.string()), // викторина: почему ответ именно такой, участник видит после голоса
    author: v.string(),
    everyone: v.boolean(), // вся команда или только приглашённые из invites
    chatId: v.optional(v.string()), // опрос для участников чата: их состав на момент создания лежит в invites
    chatName: v.optional(v.string()),
    multiple: v.boolean(),
    anonymous: v.boolean(),
    addOptions: v.boolean(),
    revote: v.boolean(),
    shuffle: v.boolean(),
    quiz: v.boolean(),
    afterClose: v.boolean(), // итоги видны только после завершения
    remindsAt: v.optional(v.number()), // когда бот сам напомнит не ответившим. Нет у опроса без срока, у слишком короткого и когда автор напоминание выключил
    closing: v.optional(v.string()), // расписания срока: завершить опрос и напомнить. Задание с другим расписанием ничего не делает
    reminding: v.optional(v.string()),
    voters: v.number(), // сколько человек проголосовало
    closesAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    reminders: v.number(), // сколько раз напомнили вручную
    remindedAt: v.optional(v.number()),
  }),
  options: defineTable({
    poll: v.ref("polls"),
    order: v.number(),
    label: v.string(), // пустой у варианта из одной картинки
    image: v.optional(v.file()),
    correct: v.optional(v.boolean()),
    addedBy: v.optional(v.string()),
    votes: v.number(), // сколько голосов у варианта: список опросов не пересчитывает их по таблице голосов
  }).index("by_poll", ["poll", "order"]),
  votes: defineTable({ poll: v.ref("polls"), option: v.ref("options"), userId: v.string() }).index("by_poll", ["poll", "userId"]),
  invites: defineTable({ poll: v.ref("polls"), userId: v.string() }).index("by_poll", ["poll", "userId"]),
});
