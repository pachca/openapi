import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";
import { taskHeight } from "../shared/card";

/** Исполнителю назначили задачу: личное сообщение со ссылкой и виджетом задачи. Текст остаётся для уведомления и поиска. */
export const assigned = job({
  docs: "Пишет исполнителю в личные сообщения, что ему назначили задачу",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.tasks.byId],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const taskResult = await ctx.runQuery(internal.tasks.byId, { id });
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (!task?.assignee) return ok(); // задачу успели удалить или снять исполнителя
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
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
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

/** Задачу без исполнителя взял сотрудник: автору сообщение, кто именно. */
export const taken = job({
  docs: "Пишет автору задачи, что её взял в работу сотрудник",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.tasks.byId],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const taskResult = await ctx.runQuery(internal.tasks.byId, { id });
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (!task?.assigneeName) return ok(); // задачу успели удалить или снять исполнителя
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(task.author), content: `${task.assigneeName} берёт в работу задачу [#${task.number} ${task.title}](${ctx.app.url}/tasks/${id})` } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
