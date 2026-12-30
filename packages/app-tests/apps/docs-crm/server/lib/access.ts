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

/** Руководитель продаж: в аудитории leads из server/deals.ts. */
export const isLead = (actor: Actor): boolean => actor.audiences.includes("leads");

/** Сделку правит её ответственный и руководитель продаж. */
export const canEdit = (actor: Actor, deal: { owner: string }): boolean => isLead(actor) || deal.owner === actor.id;
