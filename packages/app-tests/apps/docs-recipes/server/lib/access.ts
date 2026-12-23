import { AppError, type Actor } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Кто вызвал функцию. Гостям и заданиям без сотрудника отказ. */
export function requireEmployee(ctx: Ctx<{}>): Actor {
  const actor = ctx.actor;
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Приложение доступно только сотрудникам", { code: "guests_denied", status: 403 });
  }
  return actor;
}

/** Пускает только владельца и администраторов пространства. */
export function requireAdmin(ctx: Ctx<{}>): Actor {
  const actor = requireEmployee(ctx);
  if (actor.role !== "owner" && actor.role !== "admin") {
    throw new AppError("Это может только администратор", { code: "forbidden", status: 403 });
  }
  return actor;
}
