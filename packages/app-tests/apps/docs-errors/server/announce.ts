import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { internal } from "../_generated/api";

// Кому и что писать, решает мутация: с экрана приходит только id своей брони
export const send = mutation({
  docs: "Ставит отправку сообщения о своей брони",
  callers: { ui: true },
  db: { read: ["bookings"] },
  schedules: { bot: [internal.notify.tell] },
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const booking = await ctx.db.get("bookings", id).unwrapOr(null);
    if (!booking || booking.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Такой брони у вас нет" });
    const text = `Бронь: ${booking.room}, ${booking.slot}`;
    return ctx.schedules.create({
      name: "Прислать бронь",
      as: "bot",
      handler: internal.notify.tell,
      args: { userId: booking.owner, text },
      delay: 0,
    });
  },
});

export const run = query({
  docs: "Чем закончилась отправка сотруднику его брони",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: { schedule: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", args.schedule)).first().unwrapOr(null);
    if (row?.fn !== "notify.tell") return ok(null);
    if (!ctx.actor || (JSON.parse(row.args) as { userId: string }).userId !== ctx.actor.id) return ok(null);
    return ok({ state: row.state, errorCode: row.errorCode }); // запуск идёт от бота, и useJobStatus его не покажет
  },
});
