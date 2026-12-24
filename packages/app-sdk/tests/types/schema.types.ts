import { defineSchema, defineTable, paginationOptsValidator, v, type DbWriter, type Doc, type Id, type Infer, type PaginationOptions, type PaginationResult } from "../../src/server.ts";

const schema = defineSchema({
  projects: defineTable({ name: v.string() }),
  tasks: defineTable({ project: v.ref("projects"), parent: v.optional(v.ref("tasks")), legacy: v.id("projects") })
    .index("by_parent", ["parent", "project"]),
  events: defineTable({ room: v.string(), on: v.string(), hour: v.optional(v.number()) }).index("by_on", ["room", "on", "hour"]),
});
type S = typeof schema;
type Task = Doc<S, "tasks">;

declare const task: Task;
declare const projectId: Id<"projects">;
declare const taskId: Id<"tasks">;

export const same: Id<"projects"> = task.project;
export const legacy: Task["project"] = task.legacy;
export const parent: Id<"tasks"> | undefined = task.parent;
export const ok: Pick<Task, "project" | "legacy"> = { project: projectId, legacy: projectId };
// @ts-expect-error ссылка на другую таблицу
export const wrongTable: Task["project"] = taskId;
// @ts-expect-error число не id
export const plainNumber: Task["project"] = 5;
export const refSchema: { readonly [key: string]: unknown } = v.ref("projects").schema;

declare const db: DbWriter<S>;
export async function writes() {
  await db.insert("tasks", { project: projectId, legacy: projectId });
  await db.patch("tasks", taskId, { parent: taskId });
  await db.patch("tasks", taskId, { parent: null });
  // @ts-expect-error обязательное поле очистить нельзя
  await db.patch("tasks", taskId, { project: null });
  // @ts-expect-error в поле v.ref("projects") id задачи
  await db.insert("tasks", { project: taskId, legacy: projectId });
}

declare const maybeParent: Id<"tasks"> | undefined;
export async function reads() {
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", taskId).eq("project", projectId)).first();
  if (maybeParent) await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error undefined в условие не передать: необязательное поле проверяют до запроса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error поле не с начала индекса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("project", projectId)).first();
}

declare const maybeHour: number | undefined;
export async function ranges() {
  const events = db.query("events");
  await events.withIndex("by_on", (q) => q.eq("room", "a").gte("on", "2026-12-01").lt("on", "2027-01-01")).collect();
  await events.withIndex("by_on", (q) => q.eq("room", "a").eq("on", "2026-12-01").gt("hour", 9).lte("hour", 18)).collect();
  await events.withIndex("by_on", (q) => q.eq("room", "a").lte("on", "2026-12-01")).collect();
  await events.withIndex("by_on", (q) => q.gt("room", "a")).collect();
  // @ts-expect-error диапазон только по следующему полю индекса
  await events.withIndex("by_on", (q) => q.gte("on", "2026-12-01")).collect();
  // @ts-expect-error поля индекса кончились
  await events.withIndex("by_on", (q) => q.eq("room", "a").eq("on", "2026-12-01").eq("hour", 9).lt("hour", 18)).collect();
  // @ts-expect-error после диапазона равенства нет
  await events.withIndex("by_on", (q) => q.eq("room", "a").gte("on", "2026-12-01").eq("hour", 9)).collect();
  // @ts-expect-error вторая граница по тому же полю
  await events.withIndex("by_on", (q) => q.eq("room", "a").gte("on", "2026-12-01").lt("hour", 18)).collect();
  // @ts-expect-error две нижние границы
  await events.withIndex("by_on", (q) => q.eq("room", "a").gte("on", "2026-12-01").gt("on", "2026-12-02")).collect();
  // @ts-expect-error нижняя граница пишется первой
  await events.withIndex("by_on", (q) => q.eq("room", "a").lt("on", "2027-01-01").gte("on", "2026-12-01")).collect();
  // @ts-expect-error значение другого типа
  await events.withIndex("by_on", (q) => q.eq("room", "a").gte("on", 20261201)).collect();
  // @ts-expect-error undefined в границу не передать
  await events.withIndex("by_on", (q) => q.eq("room", "a").eq("on", "2026-12-01").gt("hour", maybeHour)).collect();
  // @ts-expect-error функция возвращает условия
  await events.withIndex("by_on", () => ({})).collect();
}

// Значение аргумента paginationOpts передают в paginate как есть
declare const opts: Infer<typeof paginationOptsValidator.fields>;
export const asOptions: PaginationOptions = opts;
export async function pages() {
  const tasks: PaginationResult<Task> = await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", taskId)).order("desc").paginate(opts);
  const last: string = (await db.query("projects").paginate({ numItems: 20, cursor: tasks.continueCursor, endCursor: tasks.continueCursor })).continueCursor;
  // @ts-expect-error без числа документов страницы нет
  await db.query("tasks").paginate({ cursor: last });
}
