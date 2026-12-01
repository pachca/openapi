import type { MutationCtx } from "@pachca/app-sdk/server";
import type schema from "../../schema";

/** Меняет счётчик в той же транзакции, в которой меняются сами данные. */
export async function bump(ctx: Pick<MutationCtx<typeof schema>, "db">, key: string, by: number): Promise<void> {
  const row = await ctx.db.query("counters").withIndex("by_key", (q) => q.eq("key", key)).first();
  if (row) await ctx.db.patch("counters", row._id, { value: row.value + by });
  else await ctx.db.insert("counters", { key, value: by });
}
