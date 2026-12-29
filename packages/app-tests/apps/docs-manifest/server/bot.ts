import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";

// Сообщение вида «/заказ 1042»: бот отвечает статусом
export const onMessage = pachcaEvent({
  docs: "Отвечает на «/заказ номер» статусом заказа",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  pachca: { bot: ["messages:create"] },
  calls: [internal.orders.byNumber],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const number = /^\/заказ\s+(\S+)/.exec(event.content)?.[1];
    if (!number) return ok();
    const orderResult = await ctx.runQuery(internal.orders.byNumber, { number });
    if (orderResult.isErr()) return err(orderResult.error);
    const order = orderResult.value;
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "discussion",
          entityId: event.chat_id,
          content: order ? `Заказ ${order.number}: ${order.status}` : `Заказа ${number} нет`,
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
