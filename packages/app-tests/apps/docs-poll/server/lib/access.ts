import { AppError, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
export function employee(actor: Actor | null): Actor {
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Приложение доступно только сотрудникам", { code: "forbidden", status: 403 });
  }
  return actor;
}

/** Опросом распоряжаются его автор и администраторы пространства. */
export const manages = (actor: Actor, author: string): boolean => actor.id === author || actor.role === "owner" || actor.role === "admin";

export const isAdmin = (actor: Actor | null): boolean => actor?.role === "owner" || actor?.role === "admin";
