import type { Ctx } from "../../_generated/server";

/** Чьё владение ключом и какое по счёту. */
export interface Hold {
  key: string;
  owner: string;
  turn: number;
}

/** Занимает ключ на срок. Отдаёт номер владения или null, если ключ держит другой. */
export async function acquire(ctx: Ctx<{ db: { write: ["locks"] } }>, key: string, owner: string, ms: number): Promise<number | null> {
  const now = Date.now();
  const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", key)).first();
  if (!lock) {
    await ctx.db.insert("locks", { key, owner, turn: 1, until: now + ms });
    return 1;
  }
  if (lock.until > now && lock.owner !== owner) return null;
  const turn = lock.turn + 1; // прежний номер больше не действует, чей бы он ни был
  await ctx.db.patch("locks", lock._id, { owner, turn, until: now + ms });
  return turn;
}

/** Продлевает владение на срок от текущего момента. false: срок уже вышел или ключ занял другой. */
export async function extend(ctx: Ctx<{ db: { write: ["locks"] } }>, hold: Hold, ms: number): Promise<boolean> {
  const now = Date.now();
  const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", hold.key)).first();
  if (!lock || lock.owner !== hold.owner || lock.turn !== hold.turn || lock.until <= now) return false;
  await ctx.db.patch("locks", lock._id, { until: now + ms });
  return true;
}

/** Отпускает ключ. false: он уже не ваш. Строка остаётся, чтобы номера владения не начались заново. */
export async function release(ctx: Ctx<{ db: { write: ["locks"] } }>, hold: Hold): Promise<boolean> {
  return extend(ctx, hold, 0);
}
