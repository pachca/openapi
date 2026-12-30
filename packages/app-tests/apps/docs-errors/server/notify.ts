import { type Result, type AppFailure, ok, err, PachcaError, v } from "@pachca/app-sdk/server";
import { job } from "../_generated/server";

export const tell = job({
  docs: "Пишет сотруднику сообщение от бота",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { userId: v.string(), text: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(args.userId), content: args.text } },
    });
    if (createMessageResult.isErr()) {
      const e = createMessageResult.error;
      // Отказ API Пачки превращаем в свой код, остальное не прячем
      if (e instanceof PachcaError) return err({ code: "send_failed", message: "Не удалось написать сообщение" });
      return err(e);
    }
    return ok();
  },
});
