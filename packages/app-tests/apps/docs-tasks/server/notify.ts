import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { taskHeight } from "../shared/card";

/** Исполнителю назначили задачу: личное сообщение со ссылкой и виджетом задачи. Текст остаётся для уведомления и поиска. */
export const assigned = internalAction({
  docs: "Пишет исполнителю в личные сообщения, что ему назначили задачу",
  pachca: { bot: ["messages:create"] },
  calls: ["tasks.byId"],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<void> => {
    const task = await ctx.runQuery(internal.tasks.byId, { id });
    if (!task?.assignee) return; // задачу успели удалить или снять исполнителя
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(task.assignee),
          content: `${task.authorName} назначает вам задачу [#${task.number} ${task.title}](${ctx.app.url}/tasks/${id})`,
          // Сообщение получает исполнитель, а он может двигать задачу: высота с кнопкой
          widget: { appId: ctx.app.id, name: "card.task", args: { id }, height: taskHeight({ ...task, canChange: true }), path: `/tasks/${id}` },
        },
      },
    });
  },
});

/** Задачу без исполнителя взял сотрудник: автору сообщение, кто именно. */
export const taken = internalAction({
  docs: "Пишет автору задачи, что её взял в работу сотрудник",
  pachca: { bot: ["messages:create"] },
  calls: ["tasks.byId"],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<void> => {
    const task = await ctx.runQuery(internal.tasks.byId, { id });
    if (!task?.assigneeName) return; // задачу успели удалить или снять исполнителя
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(task.author), content: `${task.assigneeName} берёт в работу задачу [#${task.number} ${task.title}](${ctx.app.url}/tasks/${id})` } },
    });
  },
});
