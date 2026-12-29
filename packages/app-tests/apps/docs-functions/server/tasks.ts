import { err, ok, type Result, type AppFailure, doc, v, type Infer } from "@pachca/app-sdk/server";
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
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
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
    const taskResult = await ownTask(ctx, args.id);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    const urlResult = (task.file) ? await ctx.files.url(task.file) : null;
    if (urlResult && urlResult.isErr()) return err(urlResult.error);
    return ok({ ...task, fileUrl: urlResult?.value ?? null });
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
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (!args.title.trim()) return err({ code: "bad_title", message: "Введите название" });
    return ctx.db.insert("tasks", { ...args, owner: ctx.actor.id, done: false });
  },
});

export const close = mutation({
  docs: "Закрывает свою задачу и ставит уведомление в чат",
  callers: { ui: true },
  db: { write: ["tasks"] },
  schedules: { bot: [internal.tasks.notify] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const taskResult = await ownTask(ctx, args.id);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (task.done) return ok();
    const patchResult = await ctx.db.patch("tasks", task._id, { done: true, hours: null });
    if (patchResult.isErr()) return err(patchResult.error);
    const createResult = await ctx.schedules.create({
      name: "Сообщить о закрытой задаче",
      as: "bot",
      handler: internal.tasks.notify,
      args: { id: task._id },
      delay: 0,
    });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

export const translate = action({
  docs: "Переводит текст через внешний сервис",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const resResult = await ctx.fetch(`https://api.example.com/translate?text=${encodeURIComponent(args.text)}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "translate_failed", message: "Переводчик не отвечает" });
    return ok(await res.text());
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
    const resResult = await ctx.fetch("https://api.example.com/feedback", { method: "POST", body: args.text });
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "feedback_rejected", message: "Сервис не принял отзыв" });
    return ok({ number: await res.text() });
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
    const resResult = await ctx.fetch(`https://api.example.com/tasks/${encodeURIComponent(args.number)}/title`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "not_found", status: 404, message: "Такой задачи в сервисе нет" });
    return ctx.job.next("save", { project: args.project, title: await res.text() });
  },
  steps: {
    save: {
      docs: "Добавляет задачу в проект",
      type: "mutation",
      db: { write: ["tasks"] },
      args: { project: v.id("projects"), title: v.string() },
      handler: async (ctx, args) => {
        if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Запустите импорт с экрана" });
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
    let project = (await ctx.db.query("projects").first().unwrapOr(null))?._id;
    if (project === undefined) {
      const created = await ctx.db.insert("projects", { title: "Сделки" });
      if (created.isErr()) return err(created.error);
      project = created.value;
    }
    const insertResult2 = await ctx.db.insert("tasks", { ...args, project, done: false });
    if (insertResult2.isErr()) return err(insertResult2.error);
    return ok();
  },
});

export const notify = job({
  docs: "Пишет сотруднику в личные сообщения, что задача закрыта",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.tasks.find],
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const taskResult = await ctx.runQuery(internal.tasks.find, { id: args.id });
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    if (!task) return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(task.owner), content: `Закрыта задача «${task.title}»` } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
