import { type Result, type AppFailure, err, ok, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который вызвал функцию. */
export function employee(actor: Actor | null): Result<Actor, AppFailure> {
  if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
  return ok(actor);
}
