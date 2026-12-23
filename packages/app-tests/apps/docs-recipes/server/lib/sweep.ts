import { internal } from "../../_generated/api";
import type { Ctx } from "../../_generated/server";

export const SWEEP_MS = 3_600_000; // очистка раз в час

/** Ставит следующую очистку и запоминает её номер. */
export async function planSweep(ctx: Ctx<{ db: { write: ["sweeps"] }; calls: ["cleanup.sweep"] }>, delay: number): Promise<void> {
  const job = await ctx.scheduler.runAfter(delay, internal.cleanup.sweep, {});
  const row = await ctx.db.query("sweeps").first();
  if (row) await ctx.db.patch("sweeps", row._id, { job });
  else await ctx.db.insert("sweeps", { job });
}

/** Ставит очистку, если её нет: таблица была пуста или прежняя цепочка остановилась. */
export async function ensureSweep(
  ctx: Ctx<{ db: { read: ["_scheduled"]; write: ["sweeps"] }; calls: ["cleanup.sweep"] }>
): Promise<void> {
  const row = await ctx.db.query("sweeps").first();
  const job = row && (await ctx.db.get("_scheduled", row.job));
  if (job?.state !== "pending") await planSweep(ctx, SWEEP_MS);
}
