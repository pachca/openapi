import { v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, mutation } from "../_generated/server";

export const plan = mutation({
  docs: "Откладывает сообщение сотрудника в чат на выбранное время",
  callers: { ui: true },
  calls: ["later.send"],
  args: { chatId: v.number(), text: v.string(), at: v.number() },
  handler: (ctx, { at, chatId, text }): Promise<Id<"_schedules">> =>
    ctx.scheduler.create({
      name: `later:${chatId}:${at}`, // второе нажатие вернёт то же расписание
      title: "Отложенное сообщение",
      as: "user",
      run: internal.later.send,
      args: { chatId, text },
      at,
    }),
});

export const send = internalAction({
  docs: "Отправляет отложенное сообщение от имени сотрудника",
  pachca: { user: ["messages:create"] },
  args: { chatId: v.number(), text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    await ctx.pachca.user.messages.createMessage({ body: { message: { entityId: args.chatId, content: args.text } } });
  },
});
