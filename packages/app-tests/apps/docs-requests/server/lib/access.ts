import { AppError, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям заявки недоступны. */
export function employee(actor: Actor | null): Actor {
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Заявки доступны только сотрудникам", { code: "forbidden", status: 403 });
  }
  return actor;
}

export const isAdmin = (actor: Actor | null): boolean => actor?.role === "owner" || actor?.role === "admin";

/** Владелец или администратор пространства: типы заявок, согласующих и сводку настраивает он. */
export function admin(actor: Actor | null): Actor {
  const who = employee(actor);
  if (!isAdmin(who)) throw new AppError("Настройки меняет администратор пространства", { code: "forbidden", status: 403 });
  return who;
}
