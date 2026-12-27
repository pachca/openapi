import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { employee } from "./lib/access";
import { canCheck, planOf, tasksOf } from "./lib/plan";

/** План того, кто открыл приложение. Его нет, пока HR не добавил сотрудника в новички. */
export const mine = query({
  docs: "Мой план первых дней с шагами и наставником",
  callers: { ui: true },
  db: { read: ["newcomers", "tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const newcomer = await ctx.db.query("newcomers").withIndex("by_user", (q) => q.eq("userId", me.id)).first();
    return newcomer ? planOf(ctx, me, newcomer) : null;
  },
});

/** Шаг отмечает сам новичок или его наставник. Когда новичок закрыл весь этап, бот пишет наставнику. */
export const check = mutation({
  docs: "Отмечает шаг плана выполненным или снимает отметку: новичок или его наставник",
  callers: { ui: true },
  db: { write: ["tasks", "newcomers"] },
  schedules: { bot: [internal.bot.finished] },
  args: { id: v.id("tasks"), done: v.boolean() },
  handler: async (ctx, { id, done }): Promise<void> => {
    const me = employee(ctx.actor);
    const task = await ctx.db.get("tasks", id);
    const newcomer = task && (await ctx.db.get("newcomers", task.newcomer));
    if (!task || !newcomer) throw new AppError("Шаг убрали из плана", { code: "not_found", status: 404 });
    if (!canCheck(me, newcomer)) throw new AppError("Шаги отмечает новичок или его наставник", { code: "forbidden", status: 403 });
    await ctx.db.patch("tasks", id, { done, doneBy: done ? me.id : null });
    if (!done || me.id !== newcomer.userId) return;

    const stage = (await tasksOf(ctx, newcomer)).filter((t) => t.stage === task.stage);
    const finished = newcomer.finished?.split(",") ?? [];
    if (stage.some((t) => t._id !== id && !t.done) || finished.includes(task.stage)) return;
    // Этап закрыт впервые: снятая и снова поставленная отметка второго сообщения не даст
    await ctx.db.patch("newcomers", newcomer._id, { finished: [...finished, task.stage].join(",") });
    await ctx.schedules.create({ name: "Сообщить наставнику об этапе", as: "bot", handler: internal.bot.finished, args: { id: newcomer._id, stage: task.stage, steps: stage.length }, delay: 0 });
  },
});
