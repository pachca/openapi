import { AppError, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

/** Проект, которым владеет тот, кто вызвал функцию. Чужой и несуществующий отвечают одинаково. */
export async function ownProject(ctx: Ctx<{ db: { read: ["projects"] } }>, id: Id<"projects">): Promise<Doc<typeof schema, "projects">> {
  const project = await ctx.db.get("projects", id);
  if (!project || project.owner !== ctx.actor?.id) throw new AppError("Проект не найден", { code: "not_found", status: 404 });
  return project;
}

/** Задача из такого проекта. Чужая и несуществующая тоже отвечают одинаково. */
export async function ownTask(ctx: Ctx<{ db: { read: ["tasks", "projects"] } }>, id: Id<"tasks">): Promise<Doc<typeof schema, "tasks">> {
  const task = await ctx.db.get("tasks", id);
  const project = task && (await ctx.db.get("projects", task.project));
  if (!project || project.owner !== ctx.actor?.id) throw new AppError("Задача не найдена", { code: "not_found", status: 404 });
  return task;
}
