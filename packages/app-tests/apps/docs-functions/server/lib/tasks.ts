import { type Result, type AppFailure, err, ok, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

export type Task = Doc<typeof schema, "tasks">;

/** Своя задача по id. Годится и для запроса, и для мутации: обеим хватает права читать tasks. */
export async function ownTask(ctx: Ctx<{ db: { read: ["tasks"] } }>, id: Id<"tasks">): Promise<Result<Task, AppFailure>> {
  const task = await ctx.db.get("tasks", id).unwrapOr(null);
  if (!task || task.owner !== ctx.actor?.id) {
    return err({ code: "not_found", status: 404, message: "Задача не найдена" });
  }
  return ok(task);
}
