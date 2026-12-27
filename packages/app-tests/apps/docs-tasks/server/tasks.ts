import { AppError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { query, mutation, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { isDate, today } from "../shared/dates";
import { COLUMNS, DOING, FIRST_COLUMN, LAST_COLUMN, LIMITS, PROJECTS } from "../shared/tasks";
import { employee } from "./lib/access";
import { membersOf } from "./people";

type Task = Doc<typeof schema, "tasks">;

/** Правят, переносят и удаляют задачу её автор и исполнитель, они же отмечают пункты чек-листа. */
const canChange = (task: Task, userId: string) => task.author === userId || task.assignee === userId;

async function found(ctx: Ctx<{ db: { read: ["tasks"] } }>, id: Task["_id"]): Promise<Task> {
  const task = await ctx.db.get("tasks", id);
  if (!task) throw new AppError("Задачу уже удалили", { code: "not_found", status: 404 });
  return task;
}

/** Доска целиком: из последней колонки сто недавно законченных, из остальных до пятисот. */
export const board = query({
  docs: "Задачи по колонкам доски с именем и фото исполнителя",
  callers: { ui: true },
  db: { read: ["tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const columns = await Promise.all(
      Object.keys(COLUMNS).map((status) => ctx.db.query("tasks").withIndex("by_status", (q) => q.eq("status", status)).order("desc").take(status === LAST_COLUMN ? 100 : 500))
    );
    const tasks = columns.flat();
    const members = await membersOf(ctx, tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));
    return tasks.map((t) => ({ ...t, assigneeName: t.assignee && members.get(t.assignee)!.name, assigneePhoto: t.assignee && members.get(t.assignee)!.src }));
  },
});

/** Задача для панели и для сообщения бота: поля, чек-лист и что может тот, кто смотрит. Удалённой нет: `null`. */
export const get = query({
  docs: "Задача с чек-листом",
  callers: { ui: true },
  db: { read: ["tasks", "checks", "people"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const task = await ctx.db.get("tasks", id);
    if (!task) return null;
    const checks = await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks);
    const members = await membersOf(ctx, [task.author, ...(task.assignee ? [task.assignee] : [])]);
    return {
      ...task,
      authorName: members.get(task.author)!.name,
      authorPhoto: members.get(task.author)!.src,
      assigneeName: task.assignee && members.get(task.assignee)!.name,
      assigneePhoto: task.assignee && members.get(task.assignee)!.src,
      checklist: checks.map((c) => ({ id: c._id, text: c.text, done: c.done })),
      canChange: canChange(task, me.id),
    };
  },
});

/** Для сообщения бота исполнителю: номер, название и кому писать. */
export const byId = query({
  docs: "Задача по id для сообщения исполнителю",
  db: { read: ["tasks", "people"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    const task = await ctx.db.get("tasks", id);
    if (!task) return null;
    const members = await membersOf(ctx, [task.author, ...(task.assignee ? [task.assignee] : [])]);
    return { ...task, authorName: members.get(task.author)!.name, assigneeName: task.assignee && members.get(task.assignee)!.name };
  },
});

/** Поля задачи из формы: общие для новой и для изменённой. Чек-лист списком пунктов. */
const fields = {
  title: v.string(),
  text: v.optional(v.string()),
  project: v.string(),
  urgent: v.boolean(),
  dueOn: v.optional(v.string()),
  assignee: v.optional(v.string()),
  // Пункты по порядку: у прежнего пункта его id, по нему сохраняется отметка
  checklist: v.array(v.object({ id: v.optional(v.id("checks")), text: v.string() })),
};

function checked(args: { title: string; text?: string; project: string; urgent: boolean; dueOn?: string; assignee?: string; checklist: { id?: Id<"checks">; text: string }[] }) {
  const title = args.title.trim();
  const text = args.text?.trim() || undefined;
  const checklist = args.checklist.map((c) => ({ id: c.id, text: c.text.trim() })).filter((c) => c.text);
  if (!title || title.length > LIMITS.title) throw new AppError(`Название от 1 до ${LIMITS.title} символов`, { code: "bad_title" });
  if (text && text.length > LIMITS.text) throw new AppError(`Описание до ${LIMITS.text} символов`, { code: "bad_text" });
  if (!Object.hasOwn(PROJECTS, args.project)) throw new AppError("Выберите проект", { code: "bad_project" });
  if (args.dueOn && !isDate(args.dueOn)) throw new AppError("Срок указан неверно", { code: "bad_due" });
  if (checklist.length > LIMITS.checks) throw new AppError(`В чек-листе до ${LIMITS.checks} пунктов`, { code: "bad_checklist" });
  if (checklist.some((c) => c.text.length > LIMITS.check)) throw new AppError(`Пункт чек-листа до ${LIMITS.check} символов`, { code: "bad_checklist" });
  return { task: { title, text, project: args.project, urgent: args.urgent, dueOn: args.dueOn || undefined, assignee: args.assignee || undefined }, checklist };
}

export const create = mutation({
  docs: "Новая задача, по умолчанию в колонке «В планах». Исполнителю бот напишет в личные сообщения",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  schedules: { bot: [internal.notify.assigned] },
  args: { ...fields, status: v.optional(v.string()) }, // колонка, куда добавили задачу с доски
  handler: async (ctx, args) => {
    const me = employee(ctx.actor);
    const { task, checklist } = checked(args);
    const status = args.status ?? FIRST_COLUMN;
    if (!(status in COLUMNS)) throw new AppError("Такой колонки нет", { code: "bad_status" });
    const last = await ctx.db.query("tasks").order("desc").first();
    const id = await ctx.db.insert("tasks", {
      ...task,
      number: (last?.number ?? 0) + 1,
      status,
      doneOn: status === LAST_COLUMN ? today() : undefined,
      author: me.id,
      checks: checklist.length,
      checked: 0,
      comments: 0,
    });
    for (const [order, { text }] of checklist.entries()) await ctx.db.insert("checks", { task: id, text, done: false, order });
    if (task.assignee && task.assignee !== me.id) await ctx.schedules.create({ name: "Сообщить исполнителю о задаче", as: "bot", handler: internal.notify.assigned, args: { id }, delay: 0 });
    return id;
  },
});

export const update = mutation({
  docs: "Изменяет задачу: автор или исполнитель. Новому исполнителю бот напишет в личные сообщения",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  schedules: { bot: [internal.notify.assigned] },
  args: { id: v.id("tasks"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    const me = employee(ctx.actor);
    const before = await found(ctx, id);
    if (!canChange(before, me.id)) throw new AppError("Задачу меняют её автор и исполнитель", { code: "forbidden", status: 403 });
    const { task, checklist } = checked(args);
    // Прежний пункт правится на месте и остаётся отмеченным, убранные удаляются, новые добавляются
    const old = new Map((await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks)).map((c) => [c._id, c]));
    let checkedCount = 0;
    for (const [order, { id: checkId, text }] of checklist.entries()) {
      const was = checkId === undefined ? undefined : old.get(checkId);
      if (was) {
        old.delete(was._id);
        checkedCount += was.done ? 1 : 0;
        await ctx.db.patch("checks", was._id, { text, order });
      } else await ctx.db.insert("checks", { task: id, text, done: false, order });
    }
    for (const gone of old.values()) await ctx.db.delete("checks", gone._id);
    // Пустое необязательное поле очищает только null
    await ctx.db.patch("tasks", id, {
      ...task,
      text: task.text ?? null,
      dueOn: task.dueOn ?? null,
      assignee: task.assignee ?? null,
      checks: checklist.length,
      checked: checkedCount,
    });
    if (task.assignee && task.assignee !== before.assignee && task.assignee !== me.id) await ctx.schedules.create({ name: "Сообщить исполнителю о задаче", as: "bot", handler: internal.notify.assigned, args: { id }, delay: 0 });
  },
});

/** Задача без исполнителя: её берёт себе любой сотрудник, она сразу встаёт в работу. Автору бот пишет, кто взял. */
export const take = mutation({
  docs: "Берёт задачу без исполнителя себе: сотрудник становится исполнителем, задача встаёт в «В работе», автору приходит сообщение от бота",
  callers: { ui: true },
  db: { write: ["tasks"] },
  schedules: { bot: [internal.notify.taken] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const task = await found(ctx, id);
    if (task.assignee === me.id) return;
    if (task.assignee) throw new AppError("Задачу уже взял другой сотрудник", { code: "taken", status: 409 });
    if (task.status === LAST_COLUMN) throw new AppError("Задача уже готова", { code: "done", status: 409 });
    await ctx.db.patch("tasks", id, { assignee: me.id, status: DOING });
    if (task.author !== me.id) await ctx.schedules.create({ name: "Сообщить автору, что задачу взяли", as: "bot", handler: internal.notify.taken, args: { id }, delay: 0 });
  },
});

/** Перенос по колонкам доски. В «Готово» задача получает день завершения, обратно его теряет. */
export const move = mutation({
  docs: "Переносит задачу в другую колонку: автор или исполнитель",
  callers: { ui: true },
  db: { write: ["tasks"] },
  args: { id: v.id("tasks"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<void> => {
    const me = employee(ctx.actor);
    if (!Object.hasOwn(COLUMNS, status)) throw new AppError("Такой колонки нет", { code: "bad_status" });
    const task = await found(ctx, id);
    if (!canChange(task, me.id)) throw new AppError("Задачу переносят её автор и исполнитель", { code: "forbidden", status: 403 });
    if (task.status === status) return;
    await ctx.db.patch("tasks", id, { status, doneOn: status === LAST_COLUMN ? today() : null });
  },
});

export const check = mutation({
  docs: "Отмечает пункт чек-листа или снимает отметку: автор или исполнитель задачи",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  args: { id: v.id("checks"), done: v.boolean() },
  handler: async (ctx, { id, done }): Promise<void> => {
    const me = employee(ctx.actor);
    const item = await ctx.db.get("checks", id);
    if (!item) throw new AppError("Пункт уже убрали из чек-листа", { code: "not_found", status: 404 });
    const task = await found(ctx, item.task);
    if (!canChange(task, me.id)) throw new AppError("Пункты отмечают автор и исполнитель задачи", { code: "forbidden", status: 403 });
    if (item.done === done) return;
    await ctx.db.patch("checks", id, { done });
    await ctx.db.patch("tasks", task._id, { checked: task.checked + (done ? 1 : -1) });
  },
});

export const remove = mutation({
  docs: "Удаляет задачу с чек-листом и комментариями: автор или исполнитель",
  callers: { ui: true },
  db: { write: ["tasks", "checks", "comments"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const task = await ctx.db.get("tasks", id);
    if (!task) return;
    if (!canChange(task, me.id)) throw new AppError("Задачу удаляют её автор и исполнитель", { code: "forbidden", status: 403 });
    // Пункты и комментарии ссылаются на задачу: сначала они, иначе удаление откажет
    for (const c of await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks)) await ctx.db.delete("checks", c._id);
    for (const c of await ctx.db.query("comments").withIndex("by_task", (q) => q.eq("task", id)).collect()) await ctx.db.delete("comments", c._id);
    await ctx.db.delete("tasks", id);
  },
});
