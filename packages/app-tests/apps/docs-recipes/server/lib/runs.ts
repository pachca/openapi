import type { Ctx } from "../../_generated/server";

/** Идёт ли работа, которую запустило расписание: она ждёт очереди или выполняется. Упавшая и законченная не идёт. */
export async function isGoing(ctx: Ctx<{ db: { read: ["_scheduled"] } }>, schedule: string | undefined): Promise<boolean> {
  if (!schedule) return false;
  const run = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", schedule)).first().unwrapOr(null);
  return run?.state === "pending" || run?.state === "running";
}
