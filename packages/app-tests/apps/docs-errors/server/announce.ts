import { AppError, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";
import { internal } from "../_generated/api";

// Кому и что писать, решает мутация: с экрана приходит только id своей брони
export const send = mutation({
  docs: "Ставит отправку сообщения о своей брони",
  callers: { iframe: true },
  db: { read: ["bookings"] },
  calls: ["notify.tell"],
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const booking = await ctx.db.get("bookings", id);
    if (!booking || booking.owner !== ctx.actor?.id) throw new AppError("Такой брони у вас нет", { code: "not_found", status: 404 });
    const text = `Бронь: ${booking.room}, ${booking.slot}`;
    return ctx.scheduler.runAfter(0, internal.notify.tell, { userId: booking.owner, text });
  },
});
