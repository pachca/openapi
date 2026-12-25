import { AppError } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { DEFAULT_PRIORITY } from "./tasks";

const PORTION = 100;

export const start = mutation({
  docs: "Запускает заполнение приоритета у старых задач",
  callers: { ui: true },
  scheduler: { bot: ["migrations.fillPriority"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Перенос запускает владелец или администратор", { code: "forbidden", status: 403 });
    }
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.migrations.fillPriority, args: {} });
  },
});

export const fillPriority = mutation({
  docs: "Заполняет приоритет у порции задач и ставит следующую порцию",
  db: { write: ["tasks"] },
  scheduler: { bot: ["migrations.fillPriority"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    // Документы без значения стоят в начале индекса
    const rows = await ctx.db.query("tasks").withIndex("by_priority").take(PORTION);
    const empty = rows.filter((task) => task.priority === undefined);
    for (const task of empty) await ctx.db.patch("tasks", task._id, { priority: DEFAULT_PRIORITY });
    // Порция полная, значит могли остаться ещё: следующую выполнит новое задание
    if (empty.length === PORTION) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.migrations.fillPriority, args: {} });
  },
});

export const done = query({
  docs: "Закончен ли перенос приоритета; не администратору null",
  callers: { ui: true },
  db: { read: ["tasks"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") return null;
    const first = await ctx.db.query("tasks").withIndex("by_priority").first();
    return first === null || first.priority !== undefined;
  },
});

export const moveTitle = mutation({
  docs: "Переносит текст заметок в заголовок порциями",
  db: { write: ["notes"] },
  scheduler: { bot: ["migrations.moveTitle"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    const rows = await ctx.db.query("notes").withIndex("by_title").take(PORTION);
    const old = rows.filter((note) => note.title === undefined);
    for (const note of old) await ctx.db.patch("notes", note._id, { title: note.text ?? "", text: null });
    if (old.length === PORTION) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.migrations.moveTitle, args: {} });
  },
});

export const startMove = mutation({
  docs: "Запускает перенос текста заметок в заголовок",
  callers: { ui: true },
  scheduler: { bot: ["migrations.moveTitle"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Перенос запускает владелец или администратор", { code: "forbidden", status: 403 });
    }
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.migrations.moveTitle, args: {} });
  },
});
