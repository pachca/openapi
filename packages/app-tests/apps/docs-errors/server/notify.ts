import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internalAction } from "../_generated/server";

export const tell = internalAction({
  docs: "Пишет сотруднику сообщение от бота",
  pachca: { bot: ["messages:create"] },
  args: { userId: v.string(), text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    try {
      await ctx.pachca.bot.messages.createMessage({
        body: { message: { entityType: "user", entityId: Number(args.userId), content: args.text } },
      });
    } catch (e) {
      // Отказ API Пачки превращаем в свой код, остальное не прячем
      if (e instanceof PachcaError) throw new AppError("Не удалось написать сообщение", { code: "send_failed" });
      throw e;
    }
  },
});
