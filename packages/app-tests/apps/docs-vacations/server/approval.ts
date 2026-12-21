import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalQuery, mutation } from "../_generated/server";
import { VACATION_HEIGHT } from "../shared/card";
import { MOSCOW } from "../shared/calendar";
import { daysIn } from "../shared/dates";
import { daysName, periodName } from "../shared/text";
import { employee } from "./lib/access";
import { membersOf } from "./people";
import { plan } from "./statuses";

export const decide = mutation({
  docs: "Согласует или отклоняет отпуск. Решает согласующий, которого назначил администратор",
  callers: { ui: true },
  db: { write: ["vacations"] },
  calls: ["statuses.put", "approval.result"],
  args: { id: v.id("vacations"), approve: v.boolean(), reason: v.optional(v.string()) },
  handler: async (ctx, { id, approve, reason }): Promise<void> => {
    const me = employee(ctx.actor);
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation || vacation.approver !== me.id) throw new AppError("Отпуск не найден", { code: "not_found", status: 404 });
    // Повторное нажатие с тем же решением ничего не меняет
    if (vacation.state === (approve ? undefined : "rejected")) return;
    if (vacation.state !== "pending") throw new AppError("Решение по этому отпуску уже принято", { code: "closed", status: 409 });
    if (approve) {
      await ctx.db.patch("vacations", id, { state: null });
      await plan(ctx, id, vacation.from, vacation.offset ?? MOSCOW);
    } else {
      await ctx.db.patch("vacations", id, { state: "rejected", reason: reason?.trim().slice(0, 500) || null });
    }
    await ctx.scheduler.runAfter(0, internal.approval.result, { id });
  },
});

export const find = internalQuery({
  docs: "Отпуск с именем сотрудника для сообщений бота",
  db: { read: ["vacations", "people"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }) => {
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation) return null;
    return { ...vacation, ownerName: (await membersOf(ctx, [vacation.owner])).get(vacation.owner)!.name };
  },
});

/** Отпуск одной строкой: «3–11 января, 9 дней». */
const period = (x: { from: string; to: string }) => `${periodName(x.from, x.to)}, ${daysName(daysIn(x.from, x.to))}`;

export const ask = internalAction({
  docs: "Пишет согласующему об отпуске с виджетом, в котором его согласуют",
  pachca: { bot: ["messages:create"] },
  calls: ["approval.find"],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const vacation = await ctx.runQuery(internal.approval.find, { id });
    if (!vacation?.approver || vacation.state !== "pending") return;
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(vacation.approver),
          // Текст остаётся для уведомления и поиска, решают в виджете
          content: `${vacation.ownerName} просит согласовать отпуск: ${period(vacation)}`,
          widget: { appId: ctx.app.id, name: "card.vacation", args: { id }, height: VACATION_HEIGHT, path: `/vacations/${id}` },
        },
      },
    });
  },
});

export const result = internalAction({
  docs: "Сообщает сотруднику, согласовали ли его отпуск, а об отказе пишет причину",
  pachca: { bot: ["messages:create"] },
  calls: ["approval.find"],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const vacation = await ctx.runQuery(internal.approval.find, { id });
    if (!vacation || vacation.state === "pending") return;
    const lines =
      vacation.state === "rejected"
        ? [`Отпуск не согласовали: ${period(vacation)}`, vacation.reason && `Причина: ${vacation.reason}`, "Поменяйте даты, и отпуск снова уйдёт на согласование."]
        : [`Отпуск согласовали: ${period(vacation)}`];
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(vacation.owner),
          content: lines.filter(Boolean).join("\n"),
          buttons: [[{ text: "Открыть отпуск", url: `${ctx.app.url}/vacations/${id}` }]],
        },
      },
    });
  },
});
