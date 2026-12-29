import { type Result, type AppFailure, err, ok, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import { endOf, MOSCOW, needsStatus, startOf } from "../shared/calendar";
import { kindOf, KINDS } from "../shared/kinds";
import { employee } from "./lib/access";

/** Планирует статус: идущему отпуску сразу, будущему на полночь первого дня. Статус ставят от имени сотрудника, поэтому расписание личное. */
export async function plan(ctx: Ctx<{ db: { write: ["vacations"] }; schedules: { user: [typeof internal.statuses.put] } }>, id: Id<"vacations">, from: string, offset: number): Promise<Result<null, AppFailure>> {
  const at = Math.max(startOf(from, offset), Date.now());
  const scheduleResult = await ctx.schedules.create({ name: "Поставить статус отсутствия", as: "user", handler: internal.statuses.put, args: { id }, at });
  if (scheduleResult.isErr()) return err(scheduleResult.error);
  const schedule = scheduleResult.value;
  const patchResult = await ctx.db.patch("vacations", id, { schedule });
  if (patchResult.isErr()) return err(patchResult.error);
  return ok();
}

/** Решение пришло после первого дня. Личное расписание ставит только сам сотрудник, поэтому кнопка в сообщении у него. */
export const now = mutation({
  docs: "Ставит статус по своему идущему отпуску, если его согласовали после первого дня",
  callers: { ui: true },
  db: { write: ["vacations"] },
  schedules: { user: [internal.statuses.put] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation || vacation.owner !== meResult.value.id) return err({ code: "not_found", status: 404, message: "Запись не найдена" });
    return needsStatus(vacation) ? plan(ctx, id, vacation.from, vacation.offset ?? MOSCOW) : ok(null);
  },
});

export const put = job({
  docs: "Ставит сотруднику статус по виду отсутствия до конца последнего дня, комментарий идёт в сообщение «Нет на месте»",
  type: "action",
  pachca: { user: ["profile_status:write"] },
  calls: [internal.statuses.find, internal.statuses.mark],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const vacationResult = await ctx.runQuery(internal.statuses.find, { id });
    if (vacationResult.isErr()) return err(vacationResult.error);
    const vacation = vacationResult.value;
    if (!vacation || vacation.owner !== ctx.actor?.id || vacation.state) return ok(); // ждущий и отклонённый отпуск статус не ставят
    const until = endOf(vacation.to, vacation.offset ?? MOSCOW);
    if (until <= Date.now()) return ok();
    const status = { ...kindOf(vacation.kind).status, expiresAt: new Date(until).toISOString(), isAway: true, awayMessage: vacation.comment ?? null };
    const updated = await ctx.pachca.user.profile.updateStatus({ body: { status } });
    const runMutationResult = await ctx.runMutation(internal.statuses.mark, { id, set: updated.isOk() });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const clear = job({
  docs: "Снимает статус отсутствия, если сотрудник не поменял его сам",
  type: "action",
  pachca: { user: ["profile_status:read", "profile_status:write"] },
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<Result<null, AppFailure>> => {
    if (ctx.actor?.id !== userId) return ok();
    const foundResult = await ctx.pachca.user.profile.getStatus({});
    if (foundResult.isErr()) return err(foundResult.error);
    const found = foundResult.value;
    const ours = Object.values(KINDS).some(({ status }) => status.title === found?.data?.title && status.emoji === found.data.emoji);
    if (ours) {
      const deleteStatusResult = await ctx.pachca.user.profile.deleteStatus({});
      if (deleteStatusResult.isErr()) return err(deleteStatusResult.error);
    }
    return ok();
  },
});

export const find = query({
  docs: "Отпуск для задания о статусе",
  db: { read: ["vacations"] },
  args: { id: v.id("vacations") },
  handler: (ctx, { id }) => ctx.db.get("vacations", id),
});

export const mark = mutation({
  docs: "Запоминает, встал ли статус",
  db: { write: ["vacations"] },
  args: { id: v.id("vacations"), set: v.boolean() },
  handler: async (ctx, { id, set }): Promise<Result<null, AppFailure>> => {
    if (await ctx.db.get("vacations", id).unwrapOr(null)) {
      const patchResult = await ctx.db.patch("vacations", id, { statusSet: set });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
