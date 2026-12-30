import { type Result, type AppFailure, err, ok, v, type Doc, type Id } from "@pachca/app-sdk/server";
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

async function found(ctx: Ctx<{ db: { read: ["tasks"] } }>, id: Task["_id"]): Promise<Result<Task, AppFailure>> {
  const task = await ctx.db.get("tasks", id).unwrapOr(null);
  if (!task) return err({ code: "not_found", status: 404, message: "Задачу уже удалили" });
  return ok(task);
}

/** Доска целиком: из последней колонки сто недавно законченных, из остальных до пятисот. */
export const board = query({
  docs: "Задачи по колонкам доски с именем и фото исполнителя",
  callers: { ui: true },
  db: { read: ["tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const columns = await Promise.all(
      Object.keys(COLUMNS).map((status) => ctx.db.query("tasks").withIndex("by_status", (q) => q.eq("status", status)).order("desc").take(status === LAST_COLUMN ? 100 : 500).unwrapOr([]))
    );
    const tasks = columns.flat();
    const members = await membersOf(ctx, tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));
    return ok(tasks.map((t) => ({ ...t, assigneeName: t.assignee && members.get(t.assignee)!.name, assigneePhoto: t.assignee && members.get(t.assignee)!.src })));
  },
});

/** Задача для панели и для сообщения бота: поля, чек-лист и что может тот, кто смотрит. Удалённой нет: `null`. */
export const get = query({
  docs: "Задача с чек-листом",
  callers: { ui: true },
  db: { read: ["tasks", "checks", "people"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const task = await ctx.db.get("tasks", id).unwrapOr(null);
    if (!task) return ok(null);
    const checks = await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks).unwrapOr([]);
    const members = await membersOf(ctx, [task.author, ...(task.assignee ? [task.assignee] : [])]);
    return ok({
      ...task,
      authorName: members.get(task.author)!.name,
      authorPhoto: members.get(task.author)!.src,
      assigneeName: task.assignee && members.get(task.assignee)!.name,
      assigneePhoto: task.assignee && members.get(task.assignee)!.src,
      checklist: checks.map((c) => ({ id: c._id, text: c.text, done: c.done })),
      canChange: canChange(task, me.id),
    });
  },
});

/** Для сообщения бота исполнителю: номер, название и кому писать. */
export const byId = query({
  docs: "Задача по id для сообщения исполнителю",
  db: { read: ["tasks", "people"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    const task = await ctx.db.get("tasks", id).unwrapOr(null);
    if (!task) return ok(null);
    const members = await membersOf(ctx, [task.author, ...(task.assignee ? [task.assignee] : [])]);
    return ok({ ...task, authorName: members.get(task.author)!.name, assigneeName: task.assignee && members.get(task.assignee)!.name });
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
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
  if (text && text.length > LIMITS.text) return err({ code: "bad_text", message: `Описание до ${LIMITS.text} символов` });
  if (!Object.hasOwn(PROJECTS, args.project)) return err({ code: "bad_project", message: "Выберите проект" });
  if (args.dueOn && !isDate(args.dueOn)) return err({ code: "bad_due", message: "Срок указан неверно" });
  if (checklist.length > LIMITS.checks) return err({ code: "bad_checklist", message: `В чек-листе до ${LIMITS.checks} пунктов` });
  if (checklist.some((c) => c.text.length > LIMITS.check)) return err({ code: "bad_checklist", message: `Пункт чек-листа до ${LIMITS.check} символов` });
  return ok({ task: { title, text, project: args.project, urgent: args.urgent, dueOn: args.dueOn || undefined, assignee: args.assignee || undefined }, checklist });
}

export const create = mutation({
  docs: "Новая задача, по умолчанию в колонке «В планах». Исполнителю бот напишет в личные сообщения",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  schedules: { bot: [internal.notify.assigned] },
  args: { ...fields, status: v.optional(v.string()) }, // колонка, куда добавили задачу с доски
  handler: async (ctx, args) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const checkedResult = checked(args);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { task, checklist } = checkedResult.value;
    const status = args.status ?? FIRST_COLUMN;
    if (!(status in COLUMNS)) return err({ code: "bad_status", message: "Такой колонки нет" });
    const last = await ctx.db.query("tasks").order("desc").first().unwrapOr(null);
    const idResult = await ctx.db.insert("tasks", {
      ...task,
      number: (last?.number ?? 0) + 1,
      status,
      doneOn: status === LAST_COLUMN ? today() : undefined,
      author: me.id,
      checks: checklist.length,
      checked: 0,
      comments: 0,
    });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const [order, { text }] of checklist.entries()) {
      const insertResult = await ctx.db.insert("checks", { task: id, text, done: false, order });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    if (task.assignee && task.assignee !== me.id) {
      const createResult = await ctx.schedules.create({ name: "Сообщить исполнителю о задаче", as: "bot", handler: internal.notify.assigned, args: { id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    return ok(id);
  },
});

export const update = mutation({
  docs: "Изменяет задачу: автор или исполнитель. Новому исполнителю бот напишет в личные сообщения",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  schedules: { bot: [internal.notify.assigned] },
  args: { id: v.id("tasks"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const beforeResult = await found(ctx, id);
    if (beforeResult.isErr()) return err(beforeResult.error);
    const before = beforeResult.value;
    if (!canChange(before, me.id)) return err({ code: "forbidden", status: 403, message: "Задачу меняют её автор и исполнитель" });
    const checkedResult = checked(args);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { task, checklist } = checkedResult.value;
    // Прежний пункт правится на месте и остаётся отмеченным, убранные удаляются, новые добавляются
    const old = new Map((await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks).unwrapOr([])).map((c) => [c._id, c]));
    let checkedCount = 0;
    for (const [order, { id: checkId, text }] of checklist.entries()) {
      const was = checkId === undefined ? undefined : old.get(checkId);
      if (was) {
        old.delete(was._id);
        checkedCount += was.done ? 1 : 0;
        const patchResult = await ctx.db.patch("checks", was._id, { text, order });
        if (patchResult.isErr()) return err(patchResult.error);
      } else {
        const insertResult = await ctx.db.insert("checks", { task: id, text, done: false, order });
        if (insertResult.isErr()) return err(insertResult.error);
      }
    }
    for (const gone of old.values()) {
      const deleteResult = await ctx.db.delete("checks", gone._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    // Пустое необязательное поле очищает только null
    const patchResult2 = await ctx.db.patch("tasks", id, {
      ...task,
      text: task.text ?? null,
      dueOn: task.dueOn ?? null,
      assignee: task.assignee ?? null,
      checks: checklist.length,
      checked: checkedCount,
    });
    if (patchResult2.isErr()) return err(patchResult2.error);
    if (task.assignee && task.assignee !== before.assignee && task.assignee !== me.id) {
      const createResult = await ctx.schedules.create({ name: "Сообщить исполнителю о задаче", as: "bot", handler: internal.notify.assigned, args: { id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    return ok();
  },
});

/** Задача без исполнителя: её берёт себе любой сотрудник, она сразу встаёт в работу. Автору бот пишет, кто взял. */
export const take = mutation({
  docs: "Берёт задачу без исполнителя себе: сотрудник становится исполнителем, задача встаёт в «В работе», автору приходит сообщение от бота",
  callers: { ui: true },
  db: { write: ["tasks"] },
  schedules: { bot: [internal.notify.taken] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const taskResult = await found(ctx, id);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (task.assignee === me.id) return ok();
    if (task.assignee) return err({ code: "taken", status: 409, message: "Задачу уже взял другой сотрудник" });
    if (task.status === LAST_COLUMN) return err({ code: "done", status: 409, message: "Задача уже готова" });
    const patchResult = await ctx.db.patch("tasks", id, { assignee: me.id, status: DOING });
    if (patchResult.isErr()) return err(patchResult.error);
    if (task.author !== me.id) {
      const createResult = await ctx.schedules.create({ name: "Сообщить автору, что задачу взяли", as: "bot", handler: internal.notify.taken, args: { id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    return ok();
  },
});

/** Перенос по колонкам доски. В «Готово» задача получает день завершения, обратно его теряет. */
export const move = mutation({
  docs: "Переносит задачу в другую колонку: автор или исполнитель",
  callers: { ui: true },
  db: { write: ["tasks"] },
  args: { id: v.id("tasks"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    if (!Object.hasOwn(COLUMNS, status)) return err({ code: "bad_status", message: "Такой колонки нет" });
    const taskResult = await found(ctx, id);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (!canChange(task, me.id)) return err({ code: "forbidden", status: 403, message: "Задачу переносят её автор и исполнитель" });
    if (task.status === status) return ok();
    const patchResult = await ctx.db.patch("tasks", id, { status, doneOn: status === LAST_COLUMN ? today() : null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const check = mutation({
  docs: "Отмечает пункт чек-листа или снимает отметку: автор или исполнитель задачи",
  callers: { ui: true },
  db: { write: ["tasks", "checks"] },
  args: { id: v.id("checks"), done: v.boolean() },
  handler: async (ctx, { id, done }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const item = await ctx.db.get("checks", id).unwrapOr(null);
    if (!item) return err({ code: "not_found", status: 404, message: "Пункт уже убрали из чек-листа" });
    const taskResult = await found(ctx, item.task);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (!canChange(task, me.id)) return err({ code: "forbidden", status: 403, message: "Пункты отмечают автор и исполнитель задачи" });
    if (item.done === done) return ok();
    const patchResult = await ctx.db.patch("checks", id, { done });
    if (patchResult.isErr()) return err(patchResult.error);
    const patchResult2 = await ctx.db.patch("tasks", task._id, { checked: task.checked + (done ? 1 : -1) });
    if (patchResult2.isErr()) return err(patchResult2.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет задачу с чек-листом и комментариями: автор или исполнитель",
  callers: { ui: true },
  db: { write: ["tasks", "checks", "comments"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const task = await ctx.db.get("tasks", id).unwrapOr(null);
    if (!task) return ok();
    if (!canChange(task, me.id)) return err({ code: "forbidden", status: 403, message: "Задачу удаляют её автор и исполнитель" });
    // Пункты и комментарии ссылаются на задачу: сначала они, иначе удаление откажет
    for (const c of await ctx.db.query("checks").withIndex("by_task", (q) => q.eq("task", id)).take(LIMITS.checks).unwrapOr([])) {
      const deleteResult = await ctx.db.delete("checks", c._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const c of await ctx.db.query("comments").withIndex("by_task", (q) => q.eq("task", id)).collect().unwrapOr([])) {
      const deleteResult2 = await ctx.db.delete("comments", c._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    const deleteResult3 = await ctx.db.delete("tasks", id);
    if (deleteResult3.isErr()) return err(deleteResult3.error);
    return ok();
  },
});
