import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, internalQuery, mutation } from "../_generated/server";

// Кто открыл приложение, видно без прав: id и роль лежат в ctx.actor
export const take = mutation({
  docs: "Записывает сотрудника дежурным на свободный день и присылает ему подтверждение от бота",
  callers: { iframe: true },
  who: { roles: ["owner", "admin", "user"] },
  db: { write: ["duties"] },
  calls: ["duties.confirm"],
  args: { day: v.string() },
  handler: async (ctx, args) => {
    const actor = ctx.actor;
    if (!actor || actor.role === "guest" || actor.role === "multi_guest") {
      throw new AppError("Дежурят только сотрудники", { code: "forbidden", status: 403 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.day)) {
      throw new AppError("День нужен в виде ГГГГ-ММ-ДД", { code: "bad_day", status: 422 });
    }
    const taken = await ctx.db
      .query("duties")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .first();
    if (taken) throw new AppError("Этот день уже занят", { code: "taken", status: 409 });
    await ctx.db.insert("duties", { day: args.day, userId: actor.id });
    await ctx.scheduler.runAfter(0, internal.duties.confirm, { day: args.day, userId: actor.id });
  },
});

// Личное сообщение от бота: согласие сотрудника не нужно
export const confirm = internalAction({
  docs: "Бот присылает сотруднику личное сообщение о его дежурстве",
  pachca: { bot: ["messages:create"] },
  args: { day: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: { entityType: "user", entityId: Number(args.userId), content: `Ваше дежурство: ${args.day}` },
      },
    });
  },
});

// Напоминание от имени сотрудника на 9:00 по Москве: без права tasks:create в pachca.user не создать
export const remind = action({
  docs: "Ставит сотруднику от его имени напоминание на 9:00 по Москве в день его дежурства",
  callers: { iframe: true },
  pachca: { user: ["tasks:create"] },
  calls: ["duties.onDay"],
  args: { day: v.string() },
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const duty = await ctx.runQuery(internal.duties.onDay, { day: args.day });
    if (duty?.userId !== ctx.actor.id) {
      throw new AppError("В этот день дежурите не вы", { code: "forbidden", status: 403 });
    }
    await ctx.pachca.user.tasks.createTask({
      body: { task: { kind: "reminder", content: "Моё дежурство", dueAt: `${duty.day}T09:00:00+03:00` } },
    });
  },
});

// График из внешнего календаря загружает администратор
export const load = action({
  docs: "Загружает график дежурств из внешнего календаря. Загружает администратор",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  fetch: ["api.example.com"],
  calls: ["duties.save"],
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("График загружает администратор", { code: "forbidden", status: 403 });
    }
    const res = await ctx.fetch("https://api.example.com/duties");
    if (!res.ok) throw new AppError("Календарь не ответил", { code: "calendar_failed" });
    const rows = (await res.json()) as { day: string; userId: string }[];
    await ctx.runMutation(internal.duties.save, { rows: rows.map(({ day, userId }) => ({ day, userId })) });
  },
});

export const save = internalMutation({
  docs: "Сохраняет график: дежурного на день добавляет или заменяет",
  db: { write: ["duties"] },
  args: { rows: v.array(v.object({ day: v.string(), userId: v.string() })) },
  handler: async (ctx, args) => {
    for (const row of args.rows) {
      const old = await ctx.db
        .query("duties")
        .withIndex("by_day", (q) => q.eq("day", row.day))
        .first();
      if (old) await ctx.db.patch("duties", old._id, { userId: row.userId });
      else await ctx.db.insert("duties", row);
    }
  },
});

export const onDay = internalQuery({
  docs: "Дежурство на день",
  db: { read: ["duties"] },
  args: { day: v.string() },
  handler: (ctx, args) =>
    ctx.db
      .query("duties")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .first(),
});
