import { err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query } from "../_generated/server";

// Кто открыл приложение, видно без прав: id и роль лежат в ctx.actor
export const take = mutation({
  docs: "Записывает сотрудника дежурным на свободный день и присылает ему подтверждение от бота",
  callers: { ui: true },
  db: { write: ["duties"] },
  schedules: { bot: [internal.duties.confirm] },
  args: { day: v.string() },
  handler: async (ctx, args) => {
    const actor = ctx.actor;
    if (!actor || actor.role === "guest" || actor.role === "multi_guest") {
      return err({ code: "forbidden", status: 403, message: "Дежурят только сотрудники" });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.day)) {
      return err({ code: "bad_day", status: 422, message: "День нужен в виде ГГГГ-ММ-ДД" });
    }
    const taken = await ctx.db
      .query("duties")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .first().unwrapOr(null);
    if (taken) return err({ code: "taken", status: 409, message: "Этот день уже занят" });
    const insertResult = await ctx.db.insert("duties", { day: args.day, userId: actor.id });
    if (insertResult.isErr()) return err(insertResult.error);
    const createResult = await ctx.schedules.create({
      name: "Подтвердить дежурство",
      as: "bot",
      handler: internal.duties.confirm,
      args: { day: args.day, userId: actor.id },
      delay: 0,
    });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

// Личное сообщение от бота: согласие сотрудника не нужно
export const confirm = job({
  docs: "Бот присылает сотруднику личное сообщение о его дежурстве",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { day: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: { entityType: "user", entityId: Number(args.userId), content: `Ваше дежурство: ${args.day}` },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

// Напоминание от имени сотрудника на 9:00 по Москве: без права tasks:create в pachca.user не создать
export const remind = action({
  docs: "Ставит сотруднику от его имени напоминание на 9:00 по Москве в день его дежурства",
  callers: { ui: true },
  pachca: { user: ["tasks:create"] },
  calls: [internal.duties.onDay],
  args: { day: v.string() },
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const dutyResult = await ctx.runQuery(internal.duties.onDay, { day: args.day });
    if (dutyResult.isErr()) return err(dutyResult.error);
    const duty = dutyResult.value;
    if (duty?.userId !== ctx.actor.id) {
      return err({ code: "forbidden", status: 403, message: "В этот день дежурите не вы" });
    }
    const createTaskResult = await ctx.pachca.user.tasks.createTask({
      body: { task: { kind: "reminder", content: "Моё дежурство", dueAt: `${duty.day}T09:00:00+03:00` } },
    });
    if (createTaskResult.isErr()) return err(createTaskResult.error);
    return ok();
  },
});

// График из внешнего календаря загружает администратор
export const load = action({
  docs: "Загружает график дежурств из внешнего календаря. Загружает администратор",
  callers: { ui: true },
  fetch: ["api.example.com"],
  calls: [internal.duties.save],
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "График загружает администратор" });
    }
    const resResult = await ctx.fetch("https://api.example.com/duties");
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "calendar_failed", message: "Календарь не ответил" });
    const rows = (await res.json()) as { day: string; userId: string }[];
    const runMutationResult = await ctx.runMutation(internal.duties.save, { rows: rows.map(({ day, userId }) => ({ day, userId })) });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const save = mutation({
  docs: "Сохраняет график: дежурного на день добавляет или заменяет",
  db: { write: ["duties"] },
  args: { rows: v.array(v.object({ day: v.string(), userId: v.string() })) },
  handler: async (ctx, args) => {
    for (const row of args.rows) {
      const old = await ctx.db
        .query("duties")
        .withIndex("by_day", (q) => q.eq("day", row.day))
        .first().unwrapOr(null);
      if (old) {
        const patchResult = await ctx.db.patch("duties", old._id, { userId: row.userId });
        if (patchResult.isErr()) return err(patchResult.error);
      } else {
        const insertResult = await ctx.db.insert("duties", row);
        if (insertResult.isErr()) return err(insertResult.error);
      }
    }
    return ok();
  },
});

export const onDay = query({
  docs: "Дежурство на день",
  db: { read: ["duties"] },
  args: { day: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("duties")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .first(),
});
