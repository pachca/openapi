import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, query, mutation } from "../_generated/server";
import { needsStatus } from "../shared/calendar";
import { VACATION_HEIGHT } from "../shared/card";
import { daysIn } from "../shared/dates";
import { daysName, periodName } from "../shared/text";
import { employee } from "./lib/access";
import { membersOf } from "./people";

export const decide = mutation({
  docs: "Согласует или отклоняет отпуск. Решает согласующий, которого назначил администратор",
  callers: { ui: true },
  db: { write: ["vacations"] },
  schedules: { bot: [internal.approval.result] },
  args: { id: v.id("vacations"), approve: v.boolean(), reason: v.optional(v.string()) },
  handler: async (ctx, { id, approve, reason }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation || vacation.approver !== me.id) return err({ code: "not_found", status: 404, message: "Отпуск не найден" });
    // Повторное нажатие с тем же решением ничего не меняет
    if (vacation.state === (approve ? undefined : "rejected")) return ok();
    if (vacation.state !== "pending") return err({ code: "closed", status: 409, message: "Решение по этому отпуску уже принято" });
    if (approve) {
      const patchResult = await ctx.db.patch("vacations", id, { state: null });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const patchResult2 = await ctx.db.patch("vacations", id, { state: "rejected", reason: reason?.trim().slice(0, 500) || null });
      if (patchResult2.isErr()) return err(patchResult2.error);
    }
    const createResult = await ctx.schedules.create({ name: "Сообщить о решении по отпуску", as: "bot", handler: internal.approval.result, args: { id }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

export const find = query({
  docs: "Отпуск с именем сотрудника для сообщений бота",
  db: { read: ["vacations", "people"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }) => {
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation) return ok(null);
    return ok({ ...vacation, ownerName: (await membersOf(ctx, [vacation.owner])).get(vacation.owner)!.name });
  },
});

/** Отпуск одной строкой: «3–11 января, 9 дней». */
const period = (x: { from: string; to: string }) => `${periodName(x.from, x.to)}, ${daysName(daysIn(x.from, x.to))}`;

export const ask = job({
  docs: "Пишет согласующему об отпуске с виджетом, в котором его согласуют",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.approval.find],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const vacationResult = await ctx.runQuery(internal.approval.find, { id });
    if (vacationResult.isErr()) return err(vacationResult.error);
    const vacation = vacationResult.value;
    if (!vacation?.approver || vacation.state !== "pending") return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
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
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

export const result = job({
  docs: "Сообщает сотруднику, согласовали ли его отпуск, а об отказе пишет причину. К идущему отпуску прикладывает кнопку статуса",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.approval.find],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const vacationResult = await ctx.runQuery(internal.approval.find, { id });
    if (vacationResult.isErr()) return err(vacationResult.error);
    const vacation = vacationResult.value;
    if (!vacation || vacation.state === "pending") return ok();
    const late = needsStatus(vacation);
    const lines =
      vacation.state === "rejected"
        ? [`Отпуск не согласовали: ${period(vacation)}`, vacation.reason && `Причина: ${vacation.reason}`, "Поменяйте даты, и отпуск снова уйдёт на согласование."]
        : [`Отпуск согласовали: ${period(vacation)}`, late && "Он уже идёт, поставьте статус кнопкой ниже: коллеги увидят, что вас нет на месте."];
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(vacation.owner),
          content: lines.filter(Boolean).join("\n"),
          ...(late
            ? { widget: { appId: ctx.app.id, name: "card.vacation", args: { id }, height: VACATION_HEIGHT, path: `/vacations/${id}` } }
            : { buttons: [[{ text: "Открыть отпуск", url: `${ctx.app.url}/vacations/${id}` }]] }),
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
