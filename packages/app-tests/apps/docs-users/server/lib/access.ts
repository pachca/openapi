import { AppError, type Actor } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

export type AppRole = "manager" | "employee";

/** Кто вызвал функцию. Гостям и заданиям без сотрудника отказ. */
export function requireEmployee(ctx: Ctx<{}>): Actor {
  const actor = ctx.actor;
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Приложение доступно только сотрудникам", { code: "guests_denied", status: 403 });
  }
  return actor;
}

/** Роль внутри приложения. Владелец и администраторы пространства руководители всегда: с них всё начинается. */
export async function roleOf(ctx: Ctx<{ db: { read: ["members"] } }>): Promise<AppRole> {
  const actor = requireEmployee(ctx);
  if (actor.role === "owner" || actor.role === "admin") return "manager";
  const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", actor.id)).first();
  return member?.role === "manager" ? "manager" : "employee";
}

/** Пускает только руководителя. */
export async function requireManager(ctx: Ctx<{ db: { read: ["members"] } }>): Promise<Actor> {
  if ((await roleOf(ctx)) !== "manager") throw new AppError("Это может только руководитель", { code: "forbidden", status: 403 });
  return requireEmployee(ctx);
}
