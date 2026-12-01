import { AppError, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который вызвал функцию. */
export function employee(actor: Actor | null): Actor {
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  return actor;
}
