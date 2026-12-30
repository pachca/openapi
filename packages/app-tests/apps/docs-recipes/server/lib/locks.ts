import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Чьё владение ключом и какое по счёту. */
export interface Hold {
  key: string;
  owner: string;
  turn: number;
}

/** Занимает ключ на срок. Отдаёт номер владения или null, если ключ держит другой. */
export async function acquire(ctx: Ctx<{ db: { write: ["locks"] } }>, key: string, owner: string, ms: number): Promise<Result<number | null, AppFailure>> {
  const now = Date.now();
  const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", key)).first().unwrapOr(null);
  if (!lock) {
    const insertResult = await ctx.db.insert("locks", { key, owner, turn: 1, until: now + ms });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok(1);
  }
  if (lock.until > now && lock.owner !== owner) return ok(null);
  const turn = lock.turn + 1; // прежний номер больше не действует, чей бы он ни был
  const patchResult = await ctx.db.patch("locks", lock._id, { owner, turn, until: now + ms });
  if (patchResult.isErr()) return err(patchResult.error);
  return ok(turn);
}

/** Продлевает владение на срок от текущего момента. false: срок уже вышел или ключ занял другой. */
export async function extend(ctx: Ctx<{ db: { write: ["locks"] } }>, hold: Hold, ms: number): Promise<Result<boolean, AppFailure>> {
  const now = Date.now();
  const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", hold.key)).first().unwrapOr(null);
  if (!lock || lock.owner !== hold.owner || lock.turn !== hold.turn || lock.until <= now) return ok(false);
  const patchResult = await ctx.db.patch("locks", lock._id, { until: now + ms });
  if (patchResult.isErr()) return err(patchResult.error);
  return ok(true);
}

/** Отпускает ключ. false: он уже не ваш. Строка остаётся, чтобы номера владения не начались заново. */
export async function release(ctx: Ctx<{ db: { write: ["locks"] } }>, hold: Hold): Promise<Result<boolean, AppFailure>> {
  return extend(ctx, hold, 0);
}
