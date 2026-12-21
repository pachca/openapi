import { connection, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, type Ctx } from "../_generated/server";
import { endOf, MOSCOW, startOf } from "../shared/calendar";
import { kindOf, KINDS } from "../shared/kinds";

/**
 * Открытый API Пачки с токеном администратора из секрета, как у сторонней интеграции: чужой статус через `ctx.pachca`
 * приложению не поставить. Токену нужны только `user_status:read` и `user_status:write`.
 */
const adminApi = connection({ host: "api.pachca.com", secret: "PACHCA_ADMIN_TOKEN", header: "Authorization", prefix: "Bearer " });

/** Ставит задание о статусе: идущему отпуску сразу, будущему на полночь первого дня. */
export async function plan(ctx: Ctx<{ db: { write: ["vacations"] }; calls: ["statuses.put"] }>, id: Id<"vacations">, from: string, offset: number): Promise<void> {
  const job = await ctx.scheduler.runAt(Math.max(startOf(from, offset), Date.now()), internal.statuses.put, { id });
  await ctx.db.patch("vacations", id, { job });
}

const url = (userId: string): `https://api.pachca.com/${string}` => `https://api.pachca.com/api/shared/v1/users/${userId}/status`;

export const put = internalAction({
  docs: "Ставит сотруднику статус по виду отсутствия до конца последнего дня, комментарий идёт в сообщение «Нет на месте»",
  fetch: [adminApi],
  calls: ["statuses.find", "statuses.mark"],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const vacation = await ctx.runQuery(internal.statuses.find, { id });
    if (!vacation || vacation.state) return; // ждущий и отклонённый отпуск статус не ставят
    const until = endOf(vacation.to, vacation.offset ?? MOSCOW);
    if (until <= Date.now()) return;
    const status = { ...kindOf(vacation.kind).status, expires_at: new Date(until).toISOString(), is_away: true, away_message: vacation.comment ?? null };
    // Без ключа в секрете `ctx.fetch` бросает ошибку: запись остаётся, а статус не ставится
    const ok = await ctx.fetch(url(vacation.owner), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).then(
      (res) => res.ok,
      () => false,
    );
    await ctx.runMutation(internal.statuses.mark, { id, set: ok });
  },
});

export const clear = internalAction({
  docs: "Снимает статус отсутствия, если сотрудник не поменял его сам",
  fetch: [adminApi],
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<void> => {
    const res = await ctx.fetch(url(userId));
    if (!res.ok) return;
    const found = (await res.json()) as { data?: { emoji: string; title: string } } | null;
    const ours = Object.values(KINDS).some(({ status }) => status.title === found?.data?.title && status.emoji === found.data.emoji);
    if (ours) await ctx.fetch(url(userId), { method: "DELETE" });
  },
});

export const find = internalQuery({
  docs: "Отпуск для задания о статусе",
  db: { read: ["vacations"] },
  args: { id: v.id("vacations") },
  handler: (ctx, { id }) => ctx.db.get("vacations", id),
});

export const mark = internalMutation({
  docs: "Запоминает, встал ли статус",
  db: { write: ["vacations"] },
  args: { id: v.id("vacations"), set: v.boolean() },
  handler: async (ctx, { id, set }): Promise<void> => {
    if (await ctx.db.get("vacations", id)) await ctx.db.patch("vacations", id, { statusSet: set });
  },
});
