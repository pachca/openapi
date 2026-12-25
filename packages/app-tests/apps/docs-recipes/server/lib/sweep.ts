import { internal } from "../../_generated/api";
import type { Ctx } from "../../_generated/server";

export const SWEEP_MS = 3_600_000; // очистка раз в час

/** Ставит следующую очистку и запоминает её номер. */
export async function planSweep(ctx: Ctx<{ db: { write: ["sweeps"] }; scheduler: { bot: ["cleanup.sweep"] } }>, delay: number): Promise<void> {
  const job = await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: delay, handler: internal.cleanup.sweep, args: {} });
  const row = await ctx.db.query("sweeps").first();
  if (row) await ctx.db.patch("sweeps", row._id, { job });
  else await ctx.db.insert("sweeps", { job });
}

/** Ставит очистку, если её нет: таблица была пуста или прежняя цепочка остановилась. */
export async function ensureSweep(
  ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["sweeps"] }; scheduler: { bot: ["cleanup.sweep"] } }>
): Promise<void> {
  const row = await ctx.db.query("sweeps").first();
  const job = row && (await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", row.job!)).first());
  if (job?.state !== "pending") await planSweep(ctx, SWEEP_MS);
}
