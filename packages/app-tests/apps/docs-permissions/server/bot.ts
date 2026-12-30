import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";

// «/дежурный 2026-12-01»: бот отвечает именем из списка сотрудников
export const onMessage = pachcaEvent({
  docs: "Отвечает в чат, кто дежурит в указанный день, на сообщение «/дежурный ГГГГ-ММ-ДД»",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  pachca: { bot: ["users:read", "messages:create"] },
  calls: [internal.duties.onDay],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const day = /^\/дежурный\s+(\d{4}-\d{2}-\d{2})/.exec(event.content)?.[1];
    if (!day) return ok();
    const dutyResult = await ctx.runQuery(internal.duties.onDay, { day });
    if (dutyResult.isErr()) return err(dutyResult.error);
    const duty = dutyResult.value;
    let content = `На ${day} дежурного нет`;
    if (duty) {
      const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(duty.userId) } });
      if (getUserResult.isErr()) return err(getUserResult.error);
      const { data } = getUserResult.value;
      content = `${day} дежурит ${data.firstName} ${data.lastName}`;
    }
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "discussion", entityId: event.chat_id, content } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
