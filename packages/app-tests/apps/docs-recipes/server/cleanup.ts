import { internalMutation } from "../_generated/server";
import { planSweep, SWEEP_MS } from "./lib/sweep";

const PORTION = 200;

export const sweep = internalMutation({
  docs: "Удаляет порцию временных записей с вышедшим сроком и ставит следующую очистку, пока таблица не пуста",
  db: { write: ["temp", "sweeps"] },
  calls: ["cleanup.sweep"],
  args: {},
  handler: async (ctx): Promise<void> => {
    const now = Date.now();
    // Индекс по сроку начинается с записей, чей срок вышел раньше всех
    const rows = await ctx.db.query("temp").withIndex("by_expires").take(PORTION);
    const expired = rows.filter((row) => row.expiresAt <= now);
    for (const row of expired) await ctx.db.delete("temp", row._id);
    if (expired.length === PORTION) await planSweep(ctx, 0); // порция полная, могли остаться ещё
    else if (expired.length < rows.length) await planSweep(ctx, SWEEP_MS); // остальным срок ещё не вышел
  },
});
