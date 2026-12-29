import { type Result, type AppFailure, err, ok, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
export function employee(actor: Actor | null): Result<Actor, AppFailure> {
  if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    return err({ code: "forbidden", status: 403, message: "Приложение доступно только сотрудникам" });
  }
  return ok(actor);
}

export const isAdmin = (actor: Actor | null): boolean => actor?.role === "owner" || actor?.role === "admin";

/** В аудитории «HR»: заводит новичков, шаблоны и материалы, видит все планы. */
export const isHr = (actor: Actor): boolean => actor.audiences.includes("hr");
