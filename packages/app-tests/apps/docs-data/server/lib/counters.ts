import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Меняет счётчик в той же транзакции, в которой меняются сами данные. */
export async function bump(ctx: Ctx<{ db: { write: ["counters"] } }>, key: string, by: number): Promise<Result<null, AppFailure>> {
  const row = await ctx.db.query("counters").withIndex("by_key", (q) => q.eq("key", key)).first().unwrapOr(null);
  if (row) {
    const patchResult = await ctx.db.patch("counters", row._id, { value: row.value + by });
    if (patchResult.isErr()) return err(patchResult.error);
  } else {
    const insertResult = await ctx.db.insert("counters", { key, value: by });
    if (insertResult.isErr()) return err(insertResult.error);
  }
  return ok();
}
