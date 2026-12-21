import { AppError, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
export function employee(actor: Actor | null): Actor {
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Приложение доступно только сотрудникам", { code: "forbidden", status: 403 });
  }
  return actor;
}

export const isAdmin = (actor: Actor | null): boolean => actor?.role === "owner" || actor?.role === "admin";

/** В аудитории «Ведут заявки»: ей открыты настройки, все заявки и замена согласующего. Состав аудитории задаёт администратор. */
export const isManager = (actor: Actor | null): boolean => actor?.audiences.includes("managers") ?? false;

/** Проверка там, где функция открыта всем, а часть ответа только аудитории «Ведут заявки». */
export function manager(actor: Actor | null): Actor {
  const who = employee(actor);
  if (!isManager(who)) throw new AppError("Это доступно тем, кто ведёт заявки", { code: "forbidden", status: 403 });
  return who;
}
