import { err, ok, type Result, type AppFailure, audience, v } from "@pachca/app-sdk/server";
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
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const mentee = await ctx.db.query("newcomers").withIndex("by_mentor", (q) => q.eq("mentor", me.id)).first().unwrapOr(null);
    return ok({ hr: isHr(me), mentor: mentee !== null });
  },
});

/** HR видит всех новичков, наставник своих. */
export const list = query({
  docs: "Новички с днём выхода, наставником и тем, сколько шагов пройдено",
  callers: { ui: true },
  db: { read: ["newcomers", "tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const newcomers = isHr(me)
      ? await ctx.db.query("newcomers").order("desc").take(LIMITS.newcomers).unwrapOr([])
      : await ctx.db.query("newcomers").withIndex("by_mentor", (q) => q.eq("mentor", me.id)).take(LIMITS.newcomers).unwrapOr([]);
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
    return ok(rows.sort((a, b) => b.startsOn.localeCompare(a.startsOn)));
  },
});

/** План новичка открывают HR, наставник и сам новичок. */
export const get = query({
  docs: "План одного новичка с шагами",
  callers: { ui: true },
  db: { read: ["newcomers", "tasks", "people"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const newcomer = await ctx.db.get("newcomers", id).unwrapOr(null);
    if (!newcomer) return ok(null);
    if (!isHr(me) && me.id !== newcomer.mentor && me.id !== newcomer.userId) {
      return err({ code: "forbidden", status: 403, message: "План видят HR, наставник и сам новичок" });
    }
    return ok(await planOf(ctx, me, newcomer));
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
  handler: async (ctx, args): Promise<Result<number, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!args.userId || !args.mentor) return err({ code: "bad_people", message: "Выберите новичка и наставника" });
    if (args.userId === args.mentor) return err({ code: "same_person", message: "Наставником станет другой сотрудник" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.startsOn)) return err({ code: "bad_date", message: "Укажите день выхода" });
    if (await ctx.db.query("newcomers").withIndex("by_user", (q) => q.eq("userId", args.userId)).first().unwrapOr(null)) {
      return err({ code: "taken", status: 409, message: "У этого сотрудника план уже есть" });
    }
    const template = await ctx.db.get("templates", args.template).unwrapOr(null);
    if (!template) return err({ code: "not_found", status: 404, message: "Шаблон удалили, выберите другой" });
    const steps = await ctx.db.query("steps").withIndex("by_template", (q) => q.eq("template", template._id)).take(LIMITS.steps).unwrapOr([]);
    if (steps.length === 0) return err({ code: "empty_template", message: "В шаблоне нет шагов: добавьте их в «Настройках»" });

    const idResult = await ctx.db.insert("newcomers", { userId: args.userId, mentor: args.mentor, startsOn: args.startsOn, template: template.title });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const { stage, order, title, minutes, text } of steps) {
      const insertResult = await ctx.db.insert("tasks", { newcomer: id, stage, order, title, minutes, text, done: false });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    // Бот здоровается в 10:00 дня выхода, а если он сегодня и десять прошло, сразу. День выхода прошёл: здороваться поздно
    if (args.startsOn >= today()) {
      const welcomeResult = await ctx.schedules.create({ name: "Приветствие новичка", as: "bot", handler: internal.bot.welcome, args: { id }, at: Math.max(at(args.startsOn, 10), Date.now()) });
      if (welcomeResult.isErr()) return err(welcomeResult.error);
      const welcome = welcomeResult.value;
      const patchResult = await ctx.db.patch("newcomers", id, { welcome });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok(id);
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
  handler: async (ctx, { id, mentor, startsOn }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const newcomer = await ctx.db.get("newcomers", id).unwrapOr(null);
    if (!newcomer) return err({ code: "not_found", status: 404, message: "Новичка уже убрали" });
    if (!mentor) return err({ code: "bad_people", message: "Выберите наставника" });
    if (mentor === newcomer.userId) return err({ code: "same_person", message: "Наставником станет другой сотрудник" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) return err({ code: "bad_date", message: "Укажите день выхода" });
    let welcome = newcomer.welcome;
    if (startsOn !== newcomer.startsOn) {
      if (welcome) {
        const cancelResult = await ctx.schedules.cancel(welcome);
        if (cancelResult.isErr()) return err(cancelResult.error);
      }
      const createResult = (startsOn >= today()) ? await ctx.schedules.create({ name: "Приветствие новичка", as: "bot", handler: internal.bot.welcome, args: { id }, at: Math.max(at(startsOn, 10), Date.now()) }) : null;
      if (createResult && createResult.isErr()) return err(createResult.error);
      welcome = createResult?.value;
    }
    const patchResult = await ctx.db.patch("newcomers", id, { mentor, startsOn, welcome: welcome ?? null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Новичка убирают вместе с планом, приветствие, которое ещё не ушло, отменяется. */
export const remove = mutation({
  docs: "Убирает новичка и его план",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["newcomers", "tasks"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const newcomer = await ctx.db.get("newcomers", id).unwrapOr(null);
    if (!newcomer) return ok();
    if (newcomer.welcome) {
      const cancelResult = await ctx.schedules.cancel(newcomer.welcome);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    for (const task of await tasksOf(ctx, newcomer)) {
      const deleteResult = await ctx.db.delete("tasks", task._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    const deleteResult2 = await ctx.db.delete("newcomers", id);
    if (deleteResult2.isErr()) return err(deleteResult2.error);
    return ok();
  },
});

/** Для сообщений бота: кто новичок, кто наставник, сколько шагов в первом этапе. */
export const forBot = query({
  docs: "Новичок и наставник с именами и шаги плана",
  db: { read: ["newcomers", "tasks", "people"] },
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }) => {
    const newcomer = await ctx.db.get("newcomers", id).unwrapOr(null);
    if (!newcomer) return ok(null);
    const members = await membersOf(ctx, [newcomer.userId, newcomer.mentor]);
    const tasks = await tasksOf(ctx, newcomer);
    return ok({ ...newcomer, name: members.get(newcomer.userId)!.name, mentorName: members.get(newcomer.mentor)!.name, tasks });
  },
});
