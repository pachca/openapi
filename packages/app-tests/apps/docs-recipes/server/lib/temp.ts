import type { Ctx } from "../../_generated/server";
import { ensureSweep } from "./sweep";

/** Права функции, которая пишет временные значения. */
type Writer = Ctx<{ db: { read: ["_scheduled"]; write: ["temp", "sweeps"] }; scheduler: { bot: ["cleanup.sweep"] } }>;

/** Значение по ключу или null, если его нет или срок вышел. */
export async function readTemp(ctx: Ctx<{ db: { read: ["temp"] } }>, key: string): Promise<string | null> {
  const row = await ctx.db.query("temp").withIndex("by_key", (q) => q.eq("key", key)).first();
  return row && row.expiresAt > Date.now() ? row.value : null;
}

/** Записывает значение до срока. Прежнее значение ключа заменяет. */
export async function writeTemp(ctx: Writer, key: string, value: string, expiresAt: number): Promise<void> {
  const row = await ctx.db.query("temp").withIndex("by_key", (q) => q.eq("key", key)).first();
  if (row) await ctx.db.patch("temp", row._id, { value, expiresAt });
  else await ctx.db.insert("temp", { key, value, expiresAt });
  await ensureSweep(ctx); // записи с вышедшим сроком удалит очистка
}

/** Засчитывает ещё один раз за промежуток. false: предел этого промежутка исчерпан. */
export async function countUp(ctx: Writer, key: string, limit: number, period: number): Promise<boolean> {
  const start = Math.floor(Date.now() / period) * period; // начало текущего часа или другого промежутка
  const slot = `${key}:${start}`;
  const used = Number((await readTemp(ctx, slot)) ?? 0);
  if (used >= limit) return false;
  await writeTemp(ctx, slot, String(used + 1), start + period);
  return true;
}
