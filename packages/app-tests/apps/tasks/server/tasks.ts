import { ok, err, type Result, type AppFailure, v, type Id } from "@pachca/app-sdk/server";
import { api, internal } from "../_generated/api";
import { action, job, mutation, pachcaEvent, query, webhook } from "../_generated/server";

export const list = query({
  docs: "Задачи сотрудника, новые сверху, с адресом картинки",
  callers: { ui: true },
  db: { read: ["tasks"] },
  files: "read",
  args: {},
  handler: async (ctx) => {
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_owner", (q) => q.eq("owner", ctx.actor?.id ?? ""))
      .order("desc")
      .collect().unwrapOr([]);
    const rows = [];
    for (const task of tasks) {
      const image = task.image ? await ctx.files.url(task.image) : null;
      if (image && image.isErr()) return err(image.error);
      rows.push({ ...task, imageUrl: image?.value ?? null });
    }
    return ok(rows);
  },
});

export const stats = query({
  docs: "Сколько задач у сотрудника и сколько сделано",
  callers: { ui: true, api: true },
  db: { read: ["tasks"] },
  args: {},
  returns: v.object({ total: v.number(), done: v.number() }),
  handler: async (ctx) => {
    const tasks = await ctx.db.query("tasks").withIndex("by_owner", (q) => q.eq("owner", ctx.actor?.id ?? "")).collect().unwrapOr([]);
    return ok({ total: tasks.length, done: tasks.filter((t) => t.done).length });
  },
});

export const add = mutation({
  docs: "Добавляет задачу сотрудника",
  callers: { ui: true, api: true },
  db: { write: ["tasks"] },
  args: { text: v.string(), note: v.optional(v.string()), image: v.optional(v.file()) },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new Error("нужен пользователь");
    if (args.text.length < 1 || args.text.length > 200) return err({ code: "bad_text", status: 400, message: "текст от 1 до 200 символов" });
    return ctx.db.insert("tasks", { text: args.text, done: false, owner: ctx.actor.id, note: args.note, image: args.image });
  },
});

export const uploadUrl = action({
  docs: "Адрес загрузки картинки к задаче",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "нужен пользователь" });
    if (!args.contentType.startsWith("image/") || args.size > 5 << 20) return err({ code: "bad_image", status: 422, message: "только картинки до 5 МБ" });
    return ctx.files.generateUploadUrl(args);
  },
});

export const toggle = mutation({
  docs: "Отмечает задачу сделанной или снимает отметку",
  callers: { ui: true },
  db: { write: ["tasks"] },
  args: { id: v.id("tasks") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const task = await ctx.db.get("tasks", args.id).unwrapOr(null);
    if (!task || task.owner !== ctx.actor?.id) throw new Error("задача не найдена");
    const patchResult = await ctx.db.patch("tasks", args.id, { done: !task.done });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok(!task.done);
  },
});

export const whoami = action({
  docs: "Кто вызвал и какое приложение",
  callers: { ui: true },
  args: {},
  handler: (ctx) => ok({ id: ctx.actor?.id ?? null, app: ctx.app }),
});

export const markReminded = job({
  docs: "Отмечает напоминание у задачи",
  type: "mutation",
  db: { write: ["tasks"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const patchResult = await ctx.db.patch("tasks", args.id, { note: ctx.actor ? `reminded:${ctx.actor.id}` : "reminded" });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const remindViaAction = job({
  docs: "Напоминание через действие",
  type: "action",
  calls: [internal.tasks.markReminded],
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => ctx.job.call(internal.tasks.markReminded, { id: args.id }),
});

export const remind = mutation({
  docs: "Ставит напоминание о задаче",
  callers: { ui: true },
  schedules: { bot: [internal.tasks.markReminded, internal.tasks.remindViaAction] },
  args: { id: v.id("tasks"), afterMs: v.number(), viaAction: v.optional(v.boolean()) },
  returns: v.string(),
  handler: (ctx, args) =>
    ctx.schedules.create({ name: "Напоминание", as: "bot", delay: args.afterMs, handler: args.viaAction ? internal.tasks.remindViaAction : internal.tasks.markReminded, args: { id: args.id } }),
});

export const jobs = query({
  docs: "Задания планировщика приложения",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("_scheduled").collect().unwrapOr([]);
    return ok(rows.map((j) => ({ id: j._id, fn: j.fn, state: j.state, error: j.error ?? null, errorCode: j.errorCode ?? null })));
  },
});

export const sendJob = job({
  docs: "Отправка с отказом по режиму, для проверки заданий",
  callers: { ui: true },
  type: "action",
  args: { text: v.string(), mode: v.optional(v.string()), ms: v.optional(v.number()) },
  returns: v.object({ text: v.string(), noActor: v.boolean() }),
  handler: async (ctx, args) => {
    if (args.ms) await new Promise((r) => setTimeout(r, args.ms));
    if (args.mode === "app") return err({ code: "mail_rejected", message: "Почта не приняла письмо" });
    if (args.mode === "crash") throw new Error("секретная деталь реализации");
    return ok({ text: args.text, noActor: ctx.actor === null });
  },
});

export const sendJobLater = mutation({
  docs: "Ставит отправку на время",
  callers: { ui: true },
  schedules: { bot: [api.tasks.sendJob] },
  args: { text: v.string(), afterMs: v.number() },
  handler: (ctx, args) => ctx.schedules.create({ name: "Отправка", as: "bot", delay: args.afterMs, handler: api.tasks.sendJob, args: { text: args.text } }),
});

export const addFromHook = mutation({
  docs: "Задача из вебхука или чата",
  db: { write: ["tasks"] },
  args: { text: v.string() },
  handler: async (ctx, args) => {
    if (ctx.actor) throw new Error("в вебхуке не должно быть пользователя");
    const insertResult = await ctx.db.insert("tasks", { text: args.text, done: false, owner: "hook" });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const orders = webhook({
  docs: "Заказы магазина с подписью и из внутренней сети",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  allow: ["127.0.0.1", "10.0.0.0/8"],
  calls: [internal.tasks.addFromHook],
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const order = JSON.parse(req.body) as { text?: string };
    if (!order.text) throw new Error("в заказе нет text");
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromHook, { text: order.text });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const crm = webhook({
  docs: "Статусы заказов из CRM",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { header: "X-Event-Id" },
  calls: [internal.tasks.addFromHook],
  body: v.object({ order_id: v.string(), status: v.string() }),
  verify: (req) => {
    if (req.method !== "POST") return ok();
    try {
      const probe = JSON.parse(req.body) as { type?: string; challenge?: string };
      if (probe.type === "url_verification") return ok({ body: String(probe.challenge) });
    } catch {}
    return ok();
  },
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromHook, { text: `crm:${req.body.order_id}:${req.body.status}` });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const onMessage = pachcaEvent({
  docs: "Задача из сообщения в чате",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  calls: [internal.tasks.addFromHook],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromHook, { text: `msg:${event.chat_id}:${event.content}` });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

