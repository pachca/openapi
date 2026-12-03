import { AppError, type Actor } from "@pachca/app-sdk/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
export function employee(actor: Actor | null): Actor {
  if (!actor || actor.role === "guest" || actor.role === "multi_guest")
    throw new AppError("Приложение доступно только сотрудникам", { code: "forbidden", status: 403 });
  return actor;
}
