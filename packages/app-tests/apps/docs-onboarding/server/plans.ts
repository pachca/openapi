import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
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
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const newcomer = await ctx.db.query("newcomers").withIndex("by_user", (q) => q.eq("userId", me.id)).first().unwrapOr(null);
    return ok(newcomer ? await planOf(ctx, me, newcomer) : null);
  },
});

/** Шаг отмечает сам новичок или его наставник. Когда новичок закрыл весь этап, бот пишет наставнику. */
export const check = mutation({
  docs: "Отмечает шаг плана выполненным или снимает отметку: новичок или его наставник",
  callers: { ui: true },
  db: { write: ["tasks", "newcomers"] },
  schedules: { bot: [internal.bot.finished] },
  args: { id: v.id("tasks"), done: v.boolean() },
  handler: async (ctx, { id, done }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const task = await ctx.db.get("tasks", id).unwrapOr(null);
    const newcomer = task && (await ctx.db.get("newcomers", task.newcomer).unwrapOr(null));
    if (!task || !newcomer) return err({ code: "not_found", status: 404, message: "Шаг убрали из плана" });
    if (!canCheck(me, newcomer)) return err({ code: "forbidden", status: 403, message: "Шаги отмечает новичок или его наставник" });
    const patchResult = await ctx.db.patch("tasks", id, { done, doneBy: done ? me.id : null });
    if (patchResult.isErr()) return err(patchResult.error);
    if (!done || me.id !== newcomer.userId) return ok();

    const stage = (await tasksOf(ctx, newcomer)).filter((t) => t.stage === task.stage);
    const finished = newcomer.finished?.split(",") ?? [];
    if (stage.some((t) => t._id !== id && !t.done) || finished.includes(task.stage)) return ok();
    // Этап закрыт впервые: снятая и снова поставленная отметка второго сообщения не даст
    const patchResult2 = await ctx.db.patch("newcomers", newcomer._id, { finished: [...finished, task.stage].join(",") });
    if (patchResult2.isErr()) return err(patchResult2.error);
    const createResult = await ctx.schedules.create({ name: "Сообщить наставнику об этапе", as: "bot", handler: internal.bot.finished, args: { id: newcomer._id, stage: task.stage, steps: stage.length }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});
