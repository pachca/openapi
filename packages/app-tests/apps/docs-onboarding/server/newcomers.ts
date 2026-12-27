import { AppError, audience, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { query, mutation } from "../_generated/server";
import { at, today } from "../shared/dates";
import { LIMITS } from "../shared/plans";
import { employee, isHr } from "./lib/access";
import { planOf, tasksOf } from "./lib/plan";
import { membersOf } from "./people";

/** Состав задают владелец и администраторы пространства. Наставник видит своих новичков и без неё. */
export const hr = audience({ name: "HR", docs: "Заводят новичков, шаблоны планов и материалы, видят планы всех новичков. Наставникам аудитория не нужна: своих новичков они видят по назначению" });

/** Что показать в шапке: раздел «Новички» видят HR и наставники своих новичков, «Настройки» с шаблонами только HR. */
export const access = query({
  docs: "Входит ли сотрудник в HR и есть ли у него новички, которых он ведёт",
  callers: { ui: true },
  db: { read: ["newcomers"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const mentee = await ctx.db.query("newcomers").withIndex("by_mentor", (q) => q.eq("mentor", me.id)).first();
    return { hr: isHr(me), mentor: mentee !== null };
  },
});

/** HR видит всех новичков, наставник своих. */
export const list = query({
  docs: "Новички с днём выхода, наставником и тем, сколько шагов пройдено",
  callers: { ui: true },
  db: { read: ["newcomers", "tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const newcomers = isHr(me)
      ? await ctx.db.query("newcomers").order("desc").take(LIMITS.newcomers)
      : await ctx.db.query("newcomers").withIndex("by_mentor", (q) => q.eq("mentor", me.id)).take(LIMITS.newcomers);
    const members = await membersOf(ctx, newcomers.flatMap((n) => [n.userId, n.mentor]));
    const rows = await Promise.all(
      newcomers.map(async (n) => {
        const tasks = await tasksOf(ctx, n);
        return {
          id: n._id,
          startsOn: n.startsOn,
          name: members.get(n.userId)!.name,
          photo: members.get(n.userId)!.src,
          mentorName: members.get(n.mentor)!.name,
          mentorPhoto: members.get(n.mentor)!.src,
          done: tasks.filter((t) => t.done).length,
          total: tasks.length,
        };
      })
    );
    // Свежие выходы сверху
    return rows.sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  },
});

/** План новичка открывают HR, наставник и сам новичок. */
export const get = query({
  docs: "План одного новичка с шагами",
  callers: { ui: true },
  db: { read: ["newcomers", "tasks", "people"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const newcomer = await ctx.db.get("newcomers", id);
    if (!newcomer) return null;
    if (!isHr(me) && me.id !== newcomer.mentor && me.id !== newcomer.userId) {
      throw new AppError("План видят HR, наставник и сам новичок", { code: "forbidden", status: 403 });
    }
    return planOf(ctx, me, newcomer);
  },
});

/** План собирается из шагов шаблона, в день выхода бот здоровается с новичком и напоминает наставнику. */
export const add = mutation({
  docs: "Добавляет новичка: план из шаблона, наставник и приветствие от бота в день выхода",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["templates", "steps"], write: ["newcomers", "tasks"] },
  schedules: { bot: [internal.bot.welcome] },
  args: { userId: v.string(), mentor: v.string(), startsOn: v.string(), template: v.id("templates") },
  handler: async (ctx, args): Promise<number> => {
    employee(ctx.actor);
    if (!args.userId || !args.mentor) throw new AppError("Выберите новичка и наставника", { code: "bad_people" });
    if (args.userId === args.mentor) throw new AppError("Наставником станет другой сотрудник", { code: "same_person" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.startsOn)) throw new AppError("Укажите день выхода", { code: "bad_date" });
    if (await ctx.db.query("newcomers").withIndex("by_user", (q) => q.eq("userId", args.userId)).first()) {
      throw new AppError("У этого сотрудника план уже есть", { code: "taken", status: 409 });
    }
    const template = await ctx.db.get("templates", args.template);
    if (!template) throw new AppError("Шаблон удалили, выберите другой", { code: "not_found", status: 404 });
    const steps = await ctx.db.query("steps").withIndex("by_template", (q) => q.eq("template", template._id)).take(LIMITS.steps);
    if (steps.length === 0) throw new AppError("В шаблоне нет шагов: добавьте их в «Настройках»", { code: "empty_template" });

    const id = await ctx.db.insert("newcomers", { userId: args.userId, mentor: args.mentor, startsOn: args.startsOn, template: template.title });
    for (const { stage, order, title, minutes, text } of steps) await ctx.db.insert("tasks", { newcomer: id, stage, order, title, minutes, text, done: false });
    // Бот здоровается в 10:00 дня выхода, а если он сегодня и десять прошло, сразу. День выхода прошёл: здороваться поздно
    if (args.startsOn >= today()) {
      const welcome = await ctx.schedules.create({ name: "Приветствие новичка", as: "bot", handler: internal.bot.welcome, args: { id }, at: Math.max(at(args.startsOn, 10), Date.now()) });
      await ctx.db.patch("newcomers", id, { welcome });
    }
    return id;
  },
});

/**
 * Правка новичка: день выхода и наставник. План и отметки остаются. Новый день выхода переносит приветствие бота: старое
 * отменяется, новое ставится, если день ещё не прошёл.
 */
export const update = mutation({
  docs: "Меняет день выхода и наставника новичка, план и отметки остаются, приветствие бота переносится",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["newcomers"] },
  schedules: { bot: [internal.bot.welcome] },
  args: { id: v.id("newcomers"), mentor: v.string(), startsOn: v.string() },
  handler: async (ctx, { id, mentor, startsOn }): Promise<void> => {
    employee(ctx.actor);
    const newcomer = await ctx.db.get("newcomers", id);
    if (!newcomer) throw new AppError("Новичка уже убрали", { code: "not_found", status: 404 });
    if (!mentor) throw new AppError("Выберите наставника", { code: "bad_people" });
    if (mentor === newcomer.userId) throw new AppError("Наставником станет другой сотрудник", { code: "same_person" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) throw new AppError("Укажите день выхода", { code: "bad_date" });
    let welcome = newcomer.welcome;
    if (startsOn !== newcomer.startsOn) {
      if (welcome) await ctx.schedules.cancel(welcome);
      welcome = startsOn >= today() ? await ctx.schedules.create({ name: "Приветствие новичка", as: "bot", handler: internal.bot.welcome, args: { id }, at: Math.max(at(startsOn, 10), Date.now()) }) : undefined;
    }
    await ctx.db.patch("newcomers", id, { mentor, startsOn, welcome: welcome ?? null });
  },
});

/** Новичка убирают вместе с планом, приветствие, которое ещё не ушло, отменяется. */
export const remove = mutation({
  docs: "Убирает новичка и его план",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["newcomers", "tasks"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    const newcomer = await ctx.db.get("newcomers", id);
    if (!newcomer) return;
    if (newcomer.welcome) await ctx.schedules.cancel(newcomer.welcome);
    for (const task of await tasksOf(ctx, newcomer)) await ctx.db.delete("tasks", task._id);
    await ctx.db.delete("newcomers", id);
  },
});

/** Для сообщений бота: кто новичок, кто наставник, сколько шагов в первом этапе. */
export const forBot = query({
  docs: "Новичок и наставник с именами и шаги плана",
  db: { read: ["newcomers", "tasks", "people"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }) => {
    const newcomer = await ctx.db.get("newcomers", id);
    if (!newcomer) return null;
    const members = await membersOf(ctx, [newcomer.userId, newcomer.mentor]);
    const tasks = await tasksOf(ctx, newcomer);
    return { ...newcomer, name: members.get(newcomer.userId)!.name, mentorName: members.get(newcomer.mentor)!.name, tasks };
  },
});
