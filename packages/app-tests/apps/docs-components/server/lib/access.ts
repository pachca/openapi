import { type Result, type AppFailure, err, ok, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
export function employee(actor: Actor | null): Result<Actor, AppFailure> {
  if (!actor || actor.role === "guest" || actor.role === "multi_guest")
    return err({ code: "forbidden", status: 403, message: "Приложение доступно только сотрудникам" });
  return ok(actor);
}
