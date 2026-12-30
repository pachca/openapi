import { type Result, type AppFailure, err, ok, doc, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { daysIn, isDate, monthsIn, overlap } from "../shared/dates";
import schema from "../schema";

function checkPeriod(from: string, to: string): Result<null, AppFailure> {
  if (!isDate(from) || !isDate(to) || from > to) return err({ code: "bad_period", status: 422, message: "Проверьте даты" });
  if (daysIn(from, to) > 366) return err({ code: "long_period", status: 422, message: "Период длиннее года" });
  return ok();
}

export const add = mutation({
  docs: "Добавляет свой отпуск, если он не пересекается с другим своим отпуском",
  callers: { ui: true, api: true },
  db: { write: ["vacations", "vacationMonths"] },
  args: { from: v.string(), to: v.string() },
  returns: v.id("vacations"),
  handler: async (ctx, { from, to }) => {
    const me = ctx.actor?.id;
    if (!me) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const checkPeriodResult = checkPeriod(from, to);
    if (checkPeriodResult.isErr()) return err(checkPeriodResult.error);
    const months = monthsIn(from, to);
    for (const month of months) {
      const rows = await ctx.db.query("vacationMonths").withIndex("by_owner", (q) => q.eq("owner", me).eq("month", month)).collect().unwrapOr([]);
      for (const row of rows) {
        const other = await ctx.db.get("vacations", row.vacation).unwrapOr(null);
        if (other && overlap(other, { from, to })) return err({ code: "overlap", status: 409, message: "На эти дни отпуск уже есть" });
      }
    }
    const vacationResult = await ctx.db.insert("vacations", { owner: me, from, to });
    if (vacationResult.isErr()) return err(vacationResult.error);
    const vacation = vacationResult.value;
    for (const month of months) {
      const insertResult = await ctx.db.insert("vacationMonths", { month, owner: me, vacation });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok(vacation);
  },
});

export const inPeriod = query({
  docs: "Отпуска сотрудников, которые пересекаются с периодом. Гостям недоступен",
  callers: { ui: true, api: true },
  db: { read: ["vacationMonths", "vacations"] },
  args: { from: v.string(), to: v.string() },
  returns: v.array(doc(schema, "vacations")),
  handler: async (ctx, { from, to }) => {
    const role = ctx.actor?.role;
    if (!role) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (role === "guest" || role === "multi_guest") return err({ code: "guests_denied", status: 403, message: "Отпуска коллег видят только сотрудники" });
    const checkPeriodResult = checkPeriod(from, to);
    if (checkPeriodResult.isErr()) return err(checkPeriodResult.error);
    const found = new Set<Id<"vacations">>(); // отпуск на стыке месяцев нашёлся бы дважды
    for (const month of monthsIn(from, to)) {
      const rows = await ctx.db.query("vacationMonths").withIndex("by_month", (q) => q.eq("month", month)).take(1000).unwrapOr([]);
      for (const row of rows) found.add(row.vacation);
    }
    const vacations = await Promise.all([...found].map((id) => ctx.db.get("vacations", id).unwrapOr(null)));
    return ok(vacations.filter((x) => x !== null).filter((x) => overlap(x, { from, to })));
  },
});

export const remove = mutation({
  docs: "Удаляет свой отпуск",
  callers: { ui: true },
  db: { write: ["vacations", "vacationMonths"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }) => {
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation || vacation.owner !== ctx.actor?.id) return err({ code: "not_found", status: 404, message: "Отпуск не найден" });
    const months = await ctx.db.query("vacationMonths").withIndex("by_vacation", (q) => q.eq("vacation", id)).collect().unwrapOr([]);
    for (const row of months) {
      const deleteResult = await ctx.db.delete("vacationMonths", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    const deleteResult2 = await ctx.db.delete("vacations", id);
    if (deleteResult2.isErr()) return err(deleteResult2.error); // последним: пока на отпуск ссылаются, удалить его нельзя
    return ok();
  },
});
