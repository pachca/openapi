import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { pachcaEvent } from "../_generated/server";

export const onRequest = pachcaEvent({
  docs: "На слово «напоминания» присылает сотруднику лично список его открытых напоминаний",
  match: { event: "message.new", addressing: ["direct", "mention", "reply"] },
  pachca: { user: ["tasks:read"], bot: ["messages:create"] },
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    if (!ctx.actor || !/напоминания/i.test(event.content)) return ok(); // без сотрудника, если написал другой бот
    const me = Number(ctx.actor.id);
    // Список читаем правами сотрудника, а отвечаем от бота и лично: в беседе его увидели бы все
    const listTasksResult = await ctx.pachca.user.tasks.listTasks({ query: { performerIds: [me], status: "undone", limit: 10 } });
    if (listTasksResult.isErr()) return err(listTasksResult.error);
    const { data } = listTasksResult.value;
    const content = data.map((task) => `- ${task.content}`).join("\n") || "Открытых напоминаний нет";
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: me, content } } });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
