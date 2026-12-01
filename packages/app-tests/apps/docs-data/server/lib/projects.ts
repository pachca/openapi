import { AppError, type Doc, type Id, type QueryCtx } from "@pachca/app-sdk/server";
import type schema from "../../schema";

type Ctx = Pick<QueryCtx<typeof schema>, "actor" | "db">;

/** Проект, которым владеет тот, кто вызвал функцию. Чужой и несуществующий отвечают одинаково. */
export async function ownProject(ctx: Ctx, id: Id<"projects">): Promise<Doc<typeof schema, "projects">> {
  const project = await ctx.db.get("projects", id);
  if (!project || project.owner !== ctx.actor?.id) throw new AppError("Проект не найден", { code: "not_found", status: 404 });
  return project;
}

/** Задача из такого проекта. Чужая и несуществующая тоже отвечают одинаково. */
export async function ownTask(ctx: Ctx, id: Id<"tasks">): Promise<Doc<typeof schema, "tasks">> {
  const task = await ctx.db.get("tasks", id);
  const project = task && (await ctx.db.get("projects", task.project));
  if (!project || project.owner !== ctx.actor?.id) throw new AppError("Задача не найдена", { code: "not_found", status: 404 });
  return task;
}
