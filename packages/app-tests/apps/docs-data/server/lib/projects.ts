import { type Result, type AppFailure, err, ok, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

/** Проект, которым владеет тот, кто вызвал функцию. Чужой и несуществующий отвечают одинаково. */
export async function ownProject(ctx: Ctx<{ db: { read: ["projects"] } }>, id: Id<"projects">): Promise<Result<Doc<typeof schema, "projects">, AppFailure>> {
  const project = await ctx.db.get("projects", id).unwrapOr(null);
  if (!project || project.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Проект не найден" });
  return ok(project);
}

/** Задача из такого проекта. Чужая и несуществующая тоже отвечают одинаково. */
export async function ownTask(ctx: Ctx<{ db: { read: ["tasks", "projects"] } }>, id: Id<"tasks">): Promise<Result<Doc<typeof schema, "tasks">, AppFailure>> {
  const task = await ctx.db.get("tasks", id).unwrapOr(null);
  const project = task && (await ctx.db.get("projects", task.project).unwrapOr(null));
  if (!project || project.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Задача не найдена" });
  return ok(task);
}
