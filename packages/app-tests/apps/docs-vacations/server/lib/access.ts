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

/** Владелец или администратор пространства: кто согласует отпуска, задаёт он. */
export function admin(actor: Actor | null): Result<Actor, AppFailure> {
  const whoResult = employee(actor);
  if (whoResult.isErr()) return err(whoResult.error);
  const who = whoResult.value;
  if (!isAdmin(who)) return err({ code: "forbidden", status: 403, message: "Правила согласования меняет администратор пространства" });
  return ok(who);
}
