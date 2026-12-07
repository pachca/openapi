import { AppError, doc, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { daysIn, isDate, monthsIn, overlap } from "../shared/dates";
import schema from "../schema";

function checkPeriod(from: string, to: string): void {
  if (!isDate(from) || !isDate(to) || from > to) throw new AppError("Проверьте даты", { code: "bad_period", status: 422 });
  if (daysIn(from, to) > 366) throw new AppError("Период длиннее года", { code: "long_period", status: 422 });
}

export const add = mutation({
  docs: "Добавляет свой отпуск, если он не пересекается с другим своим отпуском",
  callers: { iframe: true, api: true },
  db: { write: ["vacations", "vacationMonths"] },
  args: { from: v.string(), to: v.string() },
  returns: v.id("vacations"),
  handler: async (ctx, { from, to }) => {
    const me = ctx.actor?.id;
    if (!me) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    checkPeriod(from, to);
    const months = monthsIn(from, to);
    for (const month of months) {
      const rows = await ctx.db.query("vacationMonths").withIndex("by_owner", (q) => q.eq("owner", me).eq("month", month)).collect();
      for (const row of rows) {
        const other = await ctx.db.get("vacations", row.vacation);
        if (other && overlap(other, { from, to })) throw new AppError("На эти дни отпуск уже есть", { code: "overlap", status: 409 });
      }
    }
    const vacation = await ctx.db.insert("vacations", { owner: me, from, to });
    for (const month of months) await ctx.db.insert("vacationMonths", { month, owner: me, vacation });
    return vacation;
  },
});

export const inPeriod = query({
  docs: "Отпуска сотрудников, которые пересекаются с периодом. Гостям недоступен",
  callers: { iframe: true, api: true },
  db: { read: ["vacationMonths", "vacations"] },
  args: { from: v.string(), to: v.string() },
  returns: v.array(doc(schema, "vacations")),
  handler: async (ctx, { from, to }) => {
    const role = ctx.actor?.role;
    if (!role) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (role === "guest" || role === "multi_guest") throw new AppError("Отпуска коллег видят только сотрудники", { code: "guests_denied", status: 403 });
    checkPeriod(from, to);
    const found = new Set<Id<"vacations">>(); // отпуск на стыке месяцев нашёлся бы дважды
    for (const month of monthsIn(from, to)) {
      const rows = await ctx.db.query("vacationMonths").withIndex("by_month", (q) => q.eq("month", month)).take(1000);
      for (const row of rows) found.add(row.vacation);
    }
    const vacations = await Promise.all([...found].map((id) => ctx.db.get("vacations", id)));
    return vacations.filter((x) => x !== null).filter((x) => overlap(x, { from, to }));
  },
});

export const remove = mutation({
  docs: "Удаляет свой отпуск",
  callers: { iframe: true },
  db: { write: ["vacations", "vacationMonths"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }) => {
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation || vacation.owner !== ctx.actor?.id) throw new AppError("Отпуск не найден", { code: "not_found", status: 404 });
    const months = await ctx.db.query("vacationMonths").withIndex("by_vacation", (q) => q.eq("vacation", id)).collect();
    for (const row of months) await ctx.db.delete("vacationMonths", row._id);
    await ctx.db.delete("vacations", id); // последним: пока на отпуск ссылаются, удалить его нельзя
  },
});
