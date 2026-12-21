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

/** Руководитель продаж: в аудитории leads из server/deals.ts. */
export const isLead = (actor: Actor): boolean => actor.audiences.includes("leads");

/** Сделку правит её ответственный и руководитель продаж. */
export const canEdit = (actor: Actor, deal: { owner: string }): boolean => isLead(actor) || deal.owner === actor.id;
