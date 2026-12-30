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

/** В аудитории «Ведут заявки»: ей открыты настройки, все заявки и замена согласующего. Состав аудитории задаёт администратор. */
export const isManager = (actor: Actor | null): boolean => actor?.audiences.includes("managers") ?? false;

/** Проверка там, где функция открыта всем, а часть ответа только аудитории «Ведут заявки». */
export function manager(actor: Actor | null): Result<Actor, AppFailure> {
  const whoResult = employee(actor);
  if (whoResult.isErr()) return err(whoResult.error);
  const who = whoResult.value;
  if (!isManager(who)) return err({ code: "forbidden", status: 403, message: "Это доступно тем, кто ведёт заявки" });
  return ok(who);
}
