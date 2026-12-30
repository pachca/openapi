import { type Result, type AppFailure, err, ok, type Actor } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Кто вызвал функцию. Гостям и заданиям без сотрудника отказ. */
export function requireEmployee(ctx: Ctx<{}>): Result<Actor, AppFailure> {
  const actor = ctx.actor;
  if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    return err({ code: "guests_denied", status: 403, message: "Приложение доступно только сотрудникам" });
  }
  return ok(actor);
}

/** Пускает только владельца и администраторов пространства. */
export function requireAdmin(ctx: Ctx<{}>): Result<Actor, AppFailure> {
  const actorResult = requireEmployee(ctx);
  if (actorResult.isErr()) return err(actorResult.error);
  const actor = actorResult.value;
  if (actor.role !== "owner" && actor.role !== "admin") {
    return err({ code: "forbidden", status: 403, message: "Это может только администратор" });
  }
  return ok(actor);
}
