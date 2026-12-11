import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalQuery } from "../_generated/server";

/** Бот пишет в личные сообщения каждому, кого выбрали в настройках. */
export const added = internalAction({
  docs: "Бот пишет о новой записи в личные сообщения каждому, кого выбрали в настройках",
  pachca: { bot: ["messages:create"] },
  calls: ["notify.watchers"],
  args: { title: v.string() },
  handler: async (ctx, { title }): Promise<void> => {
    for (const { userId } of await ctx.runQuery(internal.notify.watchers, {})) {
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content: `Новая запись: ${title}\n${ctx.app.url}` } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e; // одному написать не удалось, остальные сообщение получат
      }
    }
  },
});

export const watchers = internalQuery({
  docs: "Сотрудники, которых оповещают о новых записях, до 200",
  db: { read: ["watchers"] },
  args: {},
  handler: (ctx) => ctx.db.query("watchers").withIndex("by_user").take(200),
});
