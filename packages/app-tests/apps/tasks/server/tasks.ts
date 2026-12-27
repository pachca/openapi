import { AppError, v, type Id } from "@pachca/app-sdk/server";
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
      .collect();
    return Promise.all(tasks.map(async (t) => ({ ...t, imageUrl: t.image ? await ctx.files.url(t.image) : null })));
  },
});

export const stats = query({
  docs: "Сколько задач у сотрудника и сколько сделано",
  callers: { ui: true, api: true },
  db: { read: ["tasks"] },
  args: {},
  returns: v.object({ total: v.number(), done: v.number() }),
  handler: async (ctx) => {
    const tasks = await ctx.db.query("tasks").withIndex("by_owner", (q) => q.eq("owner", ctx.actor?.id ?? "")).collect();
    return { total: tasks.length, done: tasks.filter((t) => t.done).length };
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
    if (args.text.length < 1 || args.text.length > 200) throw new AppError("текст от 1 до 200 символов", { code: "bad_text", status: 400 });
    return ctx.db.insert("tasks", { text: args.text, done: false, owner: ctx.actor.id, note: args.note, image: args.image });
  },
});

export const uploadUrl = action({
  docs: "Адрес загрузки картинки к задаче",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: (ctx, args) => {
    if (!ctx.actor) throw new AppError("нужен пользователь", { code: "unauthorized", status: 401 });
    if (!args.contentType.startsWith("image/") || args.size > 5 << 20) throw new AppError("только картинки до 5 МБ", { code: "bad_image", status: 422 });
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
    const task = await ctx.db.get("tasks", args.id);
    if (!task || task.owner !== ctx.actor?.id) throw new Error("задача не найдена");
    await ctx.db.patch("tasks", args.id, { done: !task.done });
    return !task.done;
  },
});

export const whoami = action({
  docs: "Кто вызвал и какое приложение",
  callers: { ui: true },
  args: {},
  handler: (ctx) => ({ id: ctx.actor?.id ?? null, app: ctx.app }),
});

export const markReminded = job({
  docs: "Отмечает напоминание у задачи",
  type: "mutation",
  db: { write: ["tasks"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    await ctx.db.patch("tasks", args.id, { note: ctx.actor ? `reminded:${ctx.actor.id}` : "reminded" });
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
    const rows = await ctx.db.query("_scheduled").collect();
    return rows.map((j) => ({ id: j._id, fn: j.fn, state: j.state, error: j.error ?? null, errorCode: j.errorCode ?? null }));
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
    if (args.mode === "app") throw new AppError("Почта не приняла письмо", { code: "mail_rejected" });
    if (args.mode === "crash") throw new Error("секретная деталь реализации");
    return { text: args.text, noActor: ctx.actor === null };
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
    await ctx.db.insert("tasks", { text: args.text, done: false, owner: "hook" });
  },
});

export const orders = webhook({
  docs: "Заказы магазина с подписью и из внутренней сети",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  allow: ["127.0.0.1", "10.0.0.0/8"],
  calls: [internal.tasks.addFromHook],
  handler: async (ctx, req): Promise<void> => {
    const order = JSON.parse(req.body) as { text?: string };
    if (!order.text) throw new Error("в заказе нет text");
    await ctx.runMutation(internal.tasks.addFromHook, { text: order.text });
  },
});

export const crm = webhook({
  docs: "Статусы заказов из CRM",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { header: "X-Event-Id" },
  calls: [internal.tasks.addFromHook],
  body: v.object({ order_id: v.string(), status: v.string() }),
  verify: (req) => {
    if (req.method !== "POST") return;
    try {
      const probe = JSON.parse(req.body) as { type?: string; challenge?: string };
      if (probe.type === "url_verification") return { body: String(probe.challenge) };
    } catch {}
  },
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.tasks.addFromHook, { text: `crm:${req.body.order_id}:${req.body.status}` });
  },
});

export const onMessage = pachcaEvent({
  docs: "Задача из сообщения в чате",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  calls: [internal.tasks.addFromHook],
  handler: async (ctx, event): Promise<void> => {
    await ctx.runMutation(internal.tasks.addFromHook, { text: `msg:${event.chat_id}:${event.content}` });
  },
});

