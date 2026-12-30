import { type Result, type AppFailure, err, ok, type Actor } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

export type AppRole = "manager" | "employee";

/** Кто вызвал функцию. Гостям и заданиям без сотрудника отказ. */
export function requireEmployee(ctx: Ctx<{}>): Result<Actor, AppFailure> {
  const actor = ctx.actor;
  if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    return err({ code: "guests_denied", status: 403, message: "Приложение доступно только сотрудникам" });
  }
  return ok(actor);
}

/** Роль внутри приложения. Владелец и администраторы пространства руководители всегда: с них всё начинается. */
export async function roleOf(ctx: Ctx<{ db: { read: ["members"] } }>): Promise<Result<AppRole, AppFailure>> {
  const actorResult = requireEmployee(ctx);
  if (actorResult.isErr()) return err(actorResult.error);
  const actor = actorResult.value;
  if (actor.role === "owner" || actor.role === "admin") return ok("manager");
  const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", actor.id)).first().unwrapOr(null);
  return ok(member?.role === "manager" ? "manager" : "employee");
}

/** Пускает только руководителя. */
export async function requireManager(ctx: Ctx<{ db: { read: ["members"] } }>): Promise<Result<Actor, AppFailure>> {
  const roleOfResult = await roleOf(ctx);
  if (roleOfResult.isErr()) return err(roleOfResult.error);
  if ((roleOfResult.value) !== "manager") return err({ code: "forbidden", status: 403, message: "Это может только руководитель" });
  return requireEmployee(ctx);
}
