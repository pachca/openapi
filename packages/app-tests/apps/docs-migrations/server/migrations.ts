import { AppError, v, type Actor } from "@pachca/app-sdk/server";
import { job, query } from "../_generated/server";
import { DEFAULT_PRIORITY } from "./tasks";

const PORTION = 100;

function checkAdmin(actor: Actor | null) {
  if (actor?.role !== "owner" && actor?.role !== "admin") {
    throw new AppError("Перенос запускает владелец или администратор", { code: "forbidden", status: 403 });
  }
}

export const fillPriority = job({
  docs: "Заполняет приоритет у старых задач порциями. Запускает администратор",
  type: "mutation",
  callers: { ui: true },
  args: {},
  returns: v.null(),
  handler: (ctx) => {
    checkAdmin(ctx.actor);
    return ctx.job.next("portion", {});
  },
  steps: {
    portion: {
      docs: "Заполняет приоритет у порции задач",
      type: "mutation",
      db: { write: ["tasks"] },
      args: {},
      handler: async (ctx) => {
        // Документы без значения стоят в начале индекса
        const rows = await ctx.db.query("tasks").withIndex("by_priority").take(PORTION);
        const empty = rows.filter((task) => task.priority === undefined);
        for (const task of empty) await ctx.db.patch("tasks", task._id, { priority: DEFAULT_PRIORITY });
        // Порция полная, значит могли остаться ещё: их возьмёт тот же шаг
        return empty.length === PORTION ? ctx.job.next("portion", {}) : null;
      },
    },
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

export const moveTitle = job({
  docs: "Переносит текст заметок в заголовок порциями. Запускает администратор",
  type: "mutation",
  callers: { ui: true },
  args: {},
  returns: v.null(),
  handler: (ctx) => {
    checkAdmin(ctx.actor);
    return ctx.job.next("portion", {});
  },
  steps: {
    portion: {
      docs: "Переносит текст порции заметок",
      type: "mutation",
      db: { write: ["notes"] },
      args: {},
      handler: async (ctx) => {
        const rows = await ctx.db.query("notes").withIndex("by_title").take(PORTION);
        const old = rows.filter((note) => note.title === undefined);
        for (const note of old) await ctx.db.patch("notes", note._id, { title: note.text ?? "", text: null });
        return old.length === PORTION ? ctx.job.next("portion", {}) : null;
      },
    },
  },
});
