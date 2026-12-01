import { AppError, v, type Infer } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, internalQuery, job, mutation, query } from "../_generated/server";
import { ownTask } from "./lib/tasks";

export const list = query({
  args: { project: v.id("projects"), done: v.optional(v.boolean()) },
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
  args: taskFields,
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!args.title.trim()) throw new AppError("Введите название", { code: "bad_title" });
    return ctx.db.insert("tasks", { ...args, owner: ctx.actor.id, done: false });
  },
});

export const close = mutation({
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<void> => {
    const task = await ownTask(ctx, args.id);
    if (task.done) return;
    await ctx.db.patch("tasks", task._id, { done: true, hours: null });
    await ctx.scheduler.runAfter(0, internal.tasks.notify, { id: task._id });
  },
});

export const translate = action({
  args: { text: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const res = await ctx.fetch(`https://api.example.com/translate?text=${encodeURIComponent(args.text)}`);
    if (!res.ok) throw new AppError("Переводчик не отвечает", { code: "translate_failed" });
    return res.text();
  },
});

export const feedback = job({
  args: { text: v.string() },
  returns: v.object({ number: v.string() }),
  handler: async (ctx, args) => {
    const res = await ctx.fetch("https://api.example.com/feedback", { method: "POST", body: args.text });
    if (!res.ok) throw new AppError("Сервис не принял отзыв", { code: "feedback_rejected" });
    return { number: await res.text() };
  },
});

export const find = internalQuery({
  args: { id: v.id("tasks") },
  handler: (ctx, args) => ctx.db.get("tasks", args.id),
});

export const addFromDeal = internalMutation({
  args: { title: v.string(), owner: v.string() },
  handler: async (ctx, args) => {
    const project =
      (await ctx.db.query("projects").first())?._id ?? (await ctx.db.insert("projects", { title: "Сделки" }));
    await ctx.db.insert("tasks", { ...args, project, done: false });
  },
});

export const notify = internalAction({
  args: { id: v.id("tasks") },
  handler: async (ctx, args): Promise<void> => {
    const task = await ctx.runQuery(internal.tasks.find, { id: args.id });
    if (!task) return;
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(task.owner), content: `Закрыта задача «${task.title}»` } },
    });
  },
});
