import { AppError, doc, v, type Infer } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query } from "../_generated/server";
import { ownTask } from "./lib/tasks";
import schema from "../schema";

export const list = query({
  docs: "Задачи сотрудника в проекте, открытые или закрытые, новые сверху",
  callers: { ui: true, api: true },
  db: { read: ["tasks"] },
  args: { project: v.id("projects"), done: v.optional(v.boolean()) },
  returns: v.array(doc(schema, "tasks")),
  handler: (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const owner = ctx.actor.id;
    return ctx.db
      .query("tasks")
      .withIndex("by_owner", (q) => q.eq("owner", owner).eq("project", args.project).eq("done", args.done ?? false))
      .order("desc")
      .take(50);
  },
});

export const get = query({
  docs: "Своя задача с адресом файла",
  callers: { ui: true },
  db: { read: ["tasks"] },
  files: "read",
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const task = await ownTask(ctx, args.id);
    return { ...task, fileUrl: task.file ? await ctx.files.url(task.file) : null };
  },
});

const taskFields = { project: v.ref("projects"), title: v.string(), hours: v.optional(v.number()) };

/** { project: Id<"projects">; title: string; hours?: number } */
export type NewTask = Infer<typeof taskFields>;

export const add = mutation({
  docs: "Добавляет задачу сотрудника в проект",
  callers: { ui: true, api: true },
  db: { write: ["tasks"] },
  args: taskFields,
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!args.title.trim()) throw new AppError("Введите название", { code: "bad_title" });
    return ctx.db.insert("tasks", { ...args, owner: ctx.actor.id, done: false });
  },
});

export const close = mutation({
  docs: "Закрывает свою задачу и ставит уведомление в чат",
  callers: { ui: true },
  db: { write: ["tasks"] },
  schedules: { bot: [internal.tasks.notify] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<void> => {
    const task = await ownTask(ctx, args.id);
    if (task.done) return;
    await ctx.db.patch("tasks", task._id, { done: true, hours: null });
    await ctx.schedules.create({
      name: "Сообщить о закрытой задаче",
      as: "bot",
      handler: internal.tasks.notify,
      args: { id: task._id },
      delay: 0,
    });
  },
});

export const translate = action({
  docs: "Переводит текст через внешний сервис",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const res = await ctx.fetch(`https://api.example.com/translate?text=${encodeURIComponent(args.text)}`);
    if (!res.ok) throw new AppError("Переводчик не отвечает", { code: "translate_failed" });
    return res.text();
  },
});

export const feedback = job({
  docs: "Отправляет отзыв во внешний сервис и возвращает его номер",
  type: "action",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.object({ number: v.string() }),
  handler: async (ctx, args) => {
    const res = await ctx.fetch("https://api.example.com/feedback", { method: "POST", body: args.text });
    if (!res.ok) throw new AppError("Сервис не принял отзыв", { code: "feedback_rejected" });
    return { number: await res.text() };
  },
});

export const importTask = job({
  docs: "Берёт задачу из внешнего сервиса и добавляет её сотруднику",
  type: "action",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { project: v.id("projects"), number: v.string() },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    const res = await ctx.fetch(`https://api.example.com/tasks/${encodeURIComponent(args.number)}/title`);
    if (!res.ok) throw new AppError("Такой задачи в сервисе нет", { code: "not_found", status: 404 });
    return ctx.job.next("save", { project: args.project, title: await res.text() });
  },
  steps: {
    save: {
      docs: "Добавляет задачу в проект",
      type: "mutation",
      db: { write: ["tasks"] },
      args: { project: v.id("projects"), title: v.string() },
      handler: async (ctx, args) => {
        if (!ctx.actor) throw new AppError("Запустите импорт с экрана", { code: "unauthorized", status: 401 });
        return ctx.db.insert("tasks", { ...args, owner: ctx.actor.id, done: false });
      },
    },
  },
});

export const find = query({
  docs: "Задача по id без проверки владельца",
  db: { read: ["tasks"] },
  args: { id: v.id("tasks") },
  handler: (ctx, args) => ctx.db.get("tasks", args.id),
});

export const addFromDeal = mutation({
  docs: "Добавляет задачу из сделки, проект берёт первый или создаёт «Сделки»",
  db: { write: ["projects", "tasks"] },
  args: { title: v.string(), owner: v.string() },
  handler: async (ctx, args) => {
    const project =
      (await ctx.db.query("projects").first())?._id ?? (await ctx.db.insert("projects", { title: "Сделки" }));
    await ctx.db.insert("tasks", { ...args, project, done: false });
  },
});

export const notify = job({
  docs: "Пишет сотруднику в личные сообщения, что задача закрыта",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.tasks.find],
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<void> => {
    const task = await ctx.runQuery(internal.tasks.find, { id: args.id });
    if (!task) return;
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(task.owner), content: `Закрыта задача «${task.title}»` } },
    });
  },
});
