import { err, ok, Result, safeTry, v } from "@pachca/app-sdk/server";
import { query } from "../_generated/server";

function required(text: string, message: string) {
  return text.trim() ? ok(text.trim()) : err({ code: "required", message });
}

export const available = query({
  docs: "Проверяет, свободна ли переговорная в выбранное время",
  callers: { ui: true },
  db: { read: ["bookings"] },
  args: { room: v.string(), slot: v.string() },
  returns: v.boolean(),
  handler: (ctx, args) =>
    safeTry(async function* () {
      const [room, slot] = yield* Result.combine([
        required(args.room, "Выберите переговорную"),
        required(args.slot, "Выберите время"),
      ]);
      return ctx.db.query("bookings")
        .withIndex("by_slot", (q) => q.eq("room", room).eq("slot", slot))
        .first()
        .map((booking) => booking === null);
    }),
});
