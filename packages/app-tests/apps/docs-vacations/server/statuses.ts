import { v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job as defineJob, mutation, query, type Ctx } from "../_generated/server";
import { endOf, MOSCOW, startOf } from "../shared/calendar";
import { kindOf, KINDS } from "../shared/kinds";

/** Ставит задание о статусе: идущему отпуску сразу, будущему на полночь первого дня. */
export async function plan(ctx: Ctx<{ db: { write: ["vacations"] }; scheduler: { user: ["statuses.put"] } }>, id: Id<"vacations">, from: string, offset: number): Promise<void> {
  const at = Math.max(startOf(from, offset), Date.now());
  if (at - Date.now() > 86_400_000) return;
  const job = await ctx.scheduler.create({ name: "Поставить статус отсутствия", as: "user", at, handler: internal.statuses.put, args: { id } });
  await ctx.db.patch("vacations", id, { job });
}

export const put = defineJob({
  docs: "Ставит сотруднику статус по виду отсутствия до конца последнего дня, комментарий идёт в сообщение «Нет на месте»",
  pachca: { user: ["profile_status:write"] },
  calls: ["statuses.find", "statuses.mark"],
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

export const clear = defineJob({
  docs: "Снимает статус отсутствия, если сотрудник не поменял его сам",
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
