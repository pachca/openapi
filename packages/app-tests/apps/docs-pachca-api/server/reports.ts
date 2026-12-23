import { AppError, bot, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

// Бот «Отчёты», к которому в чатах уже привыкли. Какой это бот, решает администратор, когда подключает его
export const reporter = bot({ name: "reporter", scopes: ["messages:create"] });

export const send = action({
  docs: "Отправляет отчёт в чат от имени бота отчётов. Отправляет администратор",
  callers: { ui: true },
  pachca: { as: { reporter: ["messages:create"] } },
  args: { chatId: v.number(), text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Отчёт отправляет администратор пространства", { code: "forbidden", status: 403 });
    }
    try {
      await ctx.pachca.as(reporter).messages.createMessage({ body: { message: { entityId: args.chatId, content: args.text } } });
    } catch (e) {
      // Бота ещё не подключили или отключили
      if ((e as { code?: string }).code === "bot_not_connected") {
        throw new AppError("Бот отчётов не подключён, его подключает администратор", { code: "no_reporter", status: 409 });
      }
      throw e;
    }
  },
});
