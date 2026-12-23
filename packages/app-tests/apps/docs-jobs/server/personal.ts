import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, mutation, query } from "../_generated/server";

export const post = internalAction({
  docs: "Присылает сотруднику список его невыполненных напоминаний",
  pachca: { user: ["tasks:read"], bot: ["messages:create"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    const me = Number(ctx.actor.id); // у функции с pachca.user сотрудник есть всегда
    const { data: tasks } = await ctx.pachca.user.tasks.listTasks({ query: { status: "undone", performerIds: [me], limit: 20 } });
    if (!tasks.length) return;
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: me, content: tasks.map((task) => `- ${task.content}`).join("\n") } },
    });
  },
});

export const save = mutation({
  docs: "Включает сотруднику утреннюю сводку его напоминаний или меняет её час",
  callers: { ui: true },
  db: { read: ["_schedules"] },
  calls: ["personal.post"],
  args: { hour: v.number(), timezone: v.string() },
  handler: async (ctx, args): Promise<void> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!Number.isInteger(args.hour) || args.hour < 0 || args.hour > 23) {
      throw new AppError("Час это целое число от 0 до 23", { code: "bad_hour" });
    }
    const owner = ctx.actor.id;
    const time = { cron: `0 ${args.hour} * * 1-5`, timezone: args.timezone };
    const old = await ctx.db
      .query("_schedules")
      .withIndex("by_actor", (q) => q.eq("actor", owner).eq("name", "my-tasks"))
      .first();
    if (old) await ctx.scheduler.update(old._id, time);
    else await ctx.scheduler.create({ name: "my-tasks", title: "Мои напоминания утром", as: "user", run: internal.personal.post, args: {}, ...time });
  },
});

export const mine = query({
  docs: "Личные расписания сотрудника: включены ли, следующий запуск и почему остановились",
  callers: { ui: true },
  db: { read: ["_schedules"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const owner = ctx.actor.id;
    const rows = await ctx.db
      .query("_schedules")
      .withIndex("by_actor", (q) => q.eq("actor", owner))
      .collect();
    return rows
      .filter((row) => row.as === "user")
      .map(({ _id, name, title, state, pauseReason, nextRunAt }) => ({ _id, title: title ?? name, state, pauseReason, nextRunAt }));
  },
});

export const setPaused = mutation({
  docs: "Ставит личное расписание сотрудника на паузу или возобновляет",
  callers: { ui: true },
  db: { read: ["_schedules"] },
  calls: ["personal.post"],
  args: { id: v.id("_schedules"), paused: v.boolean() },
  handler: async (ctx, args): Promise<boolean> => {
    const schedule = await ctx.db.get("_schedules", args.id);
    if (!schedule || schedule.as !== "user" || schedule.actor !== ctx.actor?.id) {
      throw new AppError("Расписания нет", { code: "not_found", status: 404 });
    }
    return args.paused ? ctx.scheduler.pause(args.id) : ctx.scheduler.resume(args.id);
  },
});
