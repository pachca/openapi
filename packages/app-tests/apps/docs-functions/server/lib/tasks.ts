import { AppError, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

export type Task = Doc<typeof schema, "tasks">;

/** Своя задача по id. Годится и для запроса, и для мутации: обеим хватает права читать tasks. */
export async function ownTask(ctx: Ctx<{ db: { read: ["tasks"] } }>, id: Id<"tasks">): Promise<Task> {
  const task = await ctx.db.get("tasks", id);
  if (!task || task.owner !== ctx.actor?.id) {
    throw new AppError("Задача не найдена", { code: "not_found", status: 404 });
  }
  return task;
}
