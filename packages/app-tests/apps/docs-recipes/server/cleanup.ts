import { cron, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";

const PORTION = 200;

export const hourly = cron({ name: "Удалить просроченное", as: "bot", handler: internal.cleanup.sweep, args: {}, interval: 3_600_000 });

export const sweep = job({
  docs: "Удаляет временные записи, у которых вышел срок",
  type: "mutation",
  args: {},
  returns: v.null(),
  handler: (ctx) => ctx.job.next("portion", {}),
  steps: {
    portion: {
      docs: "Удаляет порцию записей",
      type: "mutation",
      db: { write: ["temp"] },
      args: {},
      handler: async (ctx) => {
        const now = Date.now();
        // Индекс по сроку начинается с записей, чей срок вышел раньше всех
        const rows = await ctx.db.query("temp").withIndex("by_expires").take(PORTION);
        const expired = rows.filter((row) => row.expiresAt <= now);
        for (const row of expired) await ctx.db.delete("temp", row._id);
        return expired.length === PORTION ? ctx.job.next("portion", {}) : null; // порция полная, могли остаться ещё
      },
    },
  },
});
