import { v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import { endOf, MOSCOW, startOf } from "../shared/calendar";
import { kindOf, KINDS } from "../shared/kinds";

/** Планирует статус: идущему отпуску сразу, будущему на полночь первого дня. Статус ставят от имени сотрудника, поэтому расписание личное. */
export async function plan(ctx: Ctx<{ db: { write: ["vacations"] }; schedules: { user: [typeof internal.statuses.put] } }>, id: Id<"vacations">, from: string, offset: number): Promise<void> {
  const at = Math.max(startOf(from, offset), Date.now());
  const schedule = await ctx.schedules.create({ name: "Поставить статус отсутствия", as: "user", handler: internal.statuses.put, args: { id }, at });
  await ctx.db.patch("vacations", id, { schedule });
}

export const put = job({
  docs: "Ставит сотруднику статус по виду отсутствия до конца последнего дня, комментарий идёт в сообщение «Нет на месте»",
  type: "action",
  pachca: { user: ["profile_status:write"] },
  calls: [internal.statuses.find, internal.statuses.mark],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const vacation = await ctx.runQuery(internal.statuses.find, { id });
    if (!vacation || vacation.owner !== ctx.actor?.id || vacation.state) return; // ждущий и отклонённый отпуск статус не ставят
    const until = endOf(vacation.to, vacation.offset ?? MOSCOW);
    if (until <= Date.now()) return;
    const status = { ...kindOf(vacation.kind).status, expiresAt: new Date(until).toISOString(), isAway: true, awayMessage: vacation.comment ?? null };
    const ok = await ctx.pachca.user.profile.updateStatus({ body: { status } }).then(() => true, () => false);
    await ctx.runMutation(internal.statuses.mark, { id, set: ok });
  },
});

export const clear = job({
  docs: "Снимает статус отсутствия, если сотрудник не поменял его сам",
  type: "action",
  pachca: { user: ["profile_status:read", "profile_status:write"] },
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<void> => {
    if (ctx.actor?.id !== userId) return;
    const found = await ctx.pachca.user.profile.getStatus({});
    const ours = Object.values(KINDS).some(({ status }) => status.title === found?.data?.title && status.emoji === found.data.emoji);
    if (ours) await ctx.pachca.user.profile.deleteStatus({});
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
  handler: async (ctx, { id, set }): Promise<void> => {
    if (await ctx.db.get("vacations", id)) await ctx.db.patch("vacations", id, { statusSet: set });
  },
});
