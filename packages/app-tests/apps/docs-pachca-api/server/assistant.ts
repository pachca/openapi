import { pachcaEvent } from "../_generated/server";

export const onRequest = pachcaEvent({
  docs: "На слово «напоминания» присылает сотруднику лично список его открытых напоминаний",
  match: { event: "message.new", addressing: ["direct", "mention", "reply"] },
  pachca: { user: ["tasks:read"], bot: ["messages:create"] },
  handler: async (ctx, event): Promise<void> => {
    if (!ctx.actor || !/напоминания/i.test(event.content)) return; // без сотрудника, если написал другой бот
    const me = Number(ctx.actor.id);
    // Список читаем правами сотрудника, а отвечаем от бота и лично: в беседе его увидели бы все
    const { data } = await ctx.pachca.user.tasks.listTasks({ query: { performerIds: [me], status: "undone", limit: 10 } });
    const content = data.map((task) => `- ${task.content}`).join("\n") || "Открытых напоминаний нет";
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: me, content } } });
  },
});
