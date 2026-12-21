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

/** В аудитории «Администраторы офиса»: заводит комнаты, меняет и отменяет чужие брони. */
export const managesOffice = (actor: Actor): boolean => actor.audiences.includes("officeAdmins");
