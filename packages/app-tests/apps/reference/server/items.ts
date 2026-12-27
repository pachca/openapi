import { AppError, audience, connection, connector, cron, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query, pachcaEvent, webhook } from "../_generated/server";
export const editors = audience({ name: "Редакторы списков", docs: "Кто добавляет пункты в списки" });
const api = connection({ host: "api.example.com", secret: "API_KEY", header: "Authorization", prefix: "Bearer " });
const tracker = connector({ name: "tracker", hosts: ["tracker.example.com", "api.tracker.example.com"], scopes: ["issues:read", "projects:read"] });

export const list = query({
  docs: "Пункты списка по отметке, по порядку",
  callers: { ui: true },
  db: { read: ["items"] },
  args: { list: v.id("lists"), done: v.optional(v.boolean()) },
  returns: v.array(v.object({ text: v.string(), rank: v.number() })),
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("items")
      .withIndex("by_list", (q) => q.eq("list", args.list).eq("done", args.done ?? false))
      .collect();
    return items.map((i) => ({ text: i.text, rank: i.rank }));
  },
});

export const add = mutation({
  docs: "Добавляет пункт в список",
  callers: { ui: true, api: true },
  audiences: [editors],
  db: { write: ["items"] },
  args: { list: v.ref("lists"), text: v.string(), image: v.optional(v.file()) },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("нужен пользователь", { status: 401, code: "auth" });
    return ctx.db.insert("items", { list: args.list, text: args.text, rank: Date.now(), done: false, image: args.image });
  },
});

export const search = action({
  docs: "Ищет во внешнем API",
  callers: { ui: true },
  fetch: [api],
  pachca: { user: ["chats:read"] },
  args: { q: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const chats = await ctx.pachca.user.chats.listChats({ query: { limit: 1 } });
    const r = await ctx.fetch(`https://api.example.com/search?q=${encodeURIComponent(args.q)}`);
    return r.status + chats.data.length;
  },
});

export const issues = action({
  docs: "Задачи сотрудника в трекере от его имени",
  callers: { ui: true },
  fetch: [tracker],
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const r = await ctx.fetch("https://api.tracker.example.com/v1/issues");
    return r.status;
  },
});

export const image = query({
  docs: "Адрес картинки пункта",
  callers: { ui: true },
  db: { read: ["items"] },
  files: "read",
  args: { id: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get("items", args.id);
    return item?.image ? ctx.files.url(item.image) : null;
  },
});

export const share = action({
  docs: "Пишет в чат число пунктов от бота, ставит отметку и личную сверку",
  callers: { ui: true },
  pachca: { bot: ["messages:create"], user: ["chats:read"] },
  calls: [internal.items.count],
  schedules: { user: [internal.items.compare], bot: [internal.items.tick] },
  args: { chat: v.number() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const n: number = await ctx.runQuery(internal.items.count, {});
    const chats = await ctx.pachca.user.chats.listChats({ query: { limit: 1 } });
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: args.chat, content: `Пунктов: ${n}` } } });
    await ctx.schedules.create({ name: "Отметка о числе пунктов", as: "bot", handler: internal.items.tick, args: { n }, delay: 0 });
    await ctx.schedules.create({ name: "Сверка с чатами", as: "user", handler: internal.items.compare, args: {}, cron: "0 6 * * 1" });
    return chats.data.length;
  },
});

export const count = query({
  docs: "Число пунктов",
  db: { read: ["items"] },
  args: {},
  handler: async (ctx) => (await ctx.db.query("items").collect()).length,
});

export const mark = mutation({
  docs: "Пункт из вебхука или задания",
  db: { write: ["lists", "items"] },
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const list = await ctx.db.insert("lists", { title: "hooks", owner: "hook" });
    await ctx.db.insert("items", { list, text: args.text, rank: 0, done: false });
  },
});

export const tick = job({
  docs: "Отметка по расписанию",
  type: "mutation",
  db: { write: ["lists", "items"] },
  args: { n: v.number() },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    const list = await ctx.db.insert("lists", { title: "ticks", owner: "bot" });
    return ctx.db.insert("items", { list, text: `tick ${args.n}`, rank: args.n, done: false });
  },
});

export const compare = job({
  docs: "Сверяет пункты с чатами сотрудника и записывает расхождение",
  type: "action",
  calls: [internal.items.count, internal.items.tick],
  pachca: { user: ["chats:read"] },
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const { data } = await ctx.pachca.user.chats.listChats({ query: { limit: 50 } });
    const n = await ctx.runQuery(internal.items.count, {});
    if (n === 0 && ctx.job.attempt === 1) return ctx.job.next("wait", { chats: data.length }, { delay: 5000 });
    return ctx.job.next("save", { diff: n - data.length, item: ctx.job.call(internal.items.tick, { n }) });
  },
  steps: {
    wait: {
      docs: "Ждёт первого пункта",
      type: "action",
      calls: [internal.items.count, internal.items.tick],
      args: { chats: v.number() },
      handler: async (ctx, { chats }) => {
        const n = await ctx.runQuery(internal.items.count, {});
        if (n === 0) return 0;
        return ctx.job.next("save", { diff: n - chats, item: ctx.job.call(internal.items.tick, { n }) });
      },
    },
    save: {
      docs: "Отмечает пункт сверки",
      type: "mutation",
      db: { write: ["items"] },
      args: { diff: v.number(), item: v.id("items") },
      handler: async (ctx, { diff, item }) => {
        await ctx.db.patch("items", item, { rank: diff, done: diff === 0 });
        return diff;
      },
    },
  },
});

export const plans = query({
  docs: "Расписания сотрудника и приложения",
  callers: { ui: true },
  schedules: { list: true },
  args: {},
  returns: v.array(v.object({ id: v.string(), name: v.string(), state: v.string() })),
  handler: async (ctx) => (await ctx.schedules.list()).map(({ id, name, state }) => ({ id, name, state })),
});

export const planArgs = query({
  docs: "Число пунктов, с которым запускается отметка",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: async (ctx, args) => (await ctx.schedules.get(args.id, internal.items.tick))?.args.n ?? null,
});

export const nightly = cron({ name: "Ночная отметка", as: "bot", handler: internal.items.tick, args: { n: 0 }, cron: "0 1 * * *" });

export const send = job({
  docs: "Отправляет пункты во внешний сервис",
  callers: { ui: true },
  type: "action",
  fetch: [api],
  args: { to: v.string(), tags: v.array(v.string()) },
  returns: v.object({ id: v.string() }),
  handler: async (ctx, args) => {
    const r = await ctx.fetch("https://api.example.com/send", { method: "POST", body: JSON.stringify(args) });
    if (!r.ok) throw new AppError("не отправлено", { code: "send_failed" });
    return { id: String(r.status) };
  },
});

export const orders = webhook({
  docs: "Заказы магазина",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { header: "X-Event-Id" },
  calls: [internal.items.mark],
  body: v.object({ order: v.object({ id: v.string() }), amount: v.number() }),
  verify: (req) => (req.method === "GET" ? { status: 200, body: "ok" } : undefined),
  reply: { body: { code: 0 } },
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.items.mark, { text: req.body.order.id });
  },
});

export const alerts = webhook({
  docs: "Оповещения мониторинга из внутренней сети",
  allow: ["10.0.0.0/8"],
  calls: [internal.items.mark],
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.items.mark, { text: req.body });
  },
});

export const onMessage = pachcaEvent({
  docs: "Отвечает на сообщение боту",
  match: { event: "message.new", addressing: ["mention", "direct", "reply"] },
  pachca: { bot: ["messages:create"] },
  handler: async (ctx, event) => {
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content: "ok" } } });
  },
});

export const onDone = pachcaEvent({
  docs: "Отмечает пункт по кнопке под сообщением",
  match: { event: "button.click", data: "done" },
  calls: [internal.items.mark],
  handler: async (ctx, event): Promise<void> => {
    await ctx.runMutation(internal.items.mark, { text: `done ${event.message_id}` });
  },
});
