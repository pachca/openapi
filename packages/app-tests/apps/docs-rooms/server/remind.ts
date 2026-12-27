import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";

/** Встреча начнётся через 10 минут: личное сообщение автору и каждому участнику. */
export const send = job({
  docs: "За 10 минут до начала пишет автору и участникам встречи, где и когда она",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.bookings.byId],
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }): Promise<void> => {
    const booking = await ctx.runQuery(internal.bookings.byId, { id });
    if (!booking) return; // бронь отменили
    const content = `Через 10 минут встреча **${booking.title}**\nПереговорка «${booking.roomName}», ${booking.start}–${booking.end}`;
    let failed = 0;
    for (const userId of booking.people) {
      try {
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Открыть бронь", url: `${ctx.app.url}/meetings/${id}` }]] } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e;
        failed++; // остальным всё равно напомним
      }
    }
    if (failed) throw new Error(`Напоминание не дошло до ${failed} из ${booking.people.length}, причина в журнале`);
  },
});
