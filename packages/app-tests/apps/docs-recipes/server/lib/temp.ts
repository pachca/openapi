import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Права функции, которая пишет временные значения. */
type Writer = Ctx<{ db: { write: ["temp"] } }>;

/** Значение по ключу или null, если его нет или срок вышел. */
export async function readTemp(ctx: Ctx<{ db: { read: ["temp"] } }>, key: string): Promise<string | null> {
  const row = await ctx.db.query("temp").withIndex("by_key", (q) => q.eq("key", key)).first().unwrapOr(null);
  return row && row.expiresAt > Date.now() ? row.value : null;
}

/** Записывает значение до срока. Прежнее значение ключа заменяет, просроченное удалит очистка. */
export async function writeTemp(ctx: Writer, key: string, value: string, expiresAt: number): Promise<Result<null, AppFailure>> {
  const row = await ctx.db.query("temp").withIndex("by_key", (q) => q.eq("key", key)).first().unwrapOr(null);
  if (row) {
    const patchResult = await ctx.db.patch("temp", row._id, { value, expiresAt });
    if (patchResult.isErr()) return err(patchResult.error);
  } else {
    const insertResult = await ctx.db.insert("temp", { key, value, expiresAt });
    if (insertResult.isErr()) return err(insertResult.error);
  }
  return ok();
}

/** Засчитывает ещё один раз за промежуток. false: предел этого промежутка исчерпан. */
export async function countUp(ctx: Writer, key: string, limit: number, period: number): Promise<Result<boolean, AppFailure>> {
  const start = Math.floor(Date.now() / period) * period; // начало текущего часа или другого промежутка
  const slot = `${key}:${start}`;
  const used = Number((await readTemp(ctx, slot)) ?? 0);
  if (used >= limit) return ok(false);
  const writeTempResult = await writeTemp(ctx, slot, String(used + 1), start + period);
  if (writeTempResult.isErr()) return err(writeTempResult.error);
  return ok(true);
}
