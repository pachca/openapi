import { AppError, audience, bot, connection, connector, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, internalQuery, job, mutation, pachcaEvent, query, webhook } from "../_generated/server";
export const editors = audience({ name: "Редакторы списков", docs: "Кто добавляет пункты в списки" });
const api = connection({ host: "api.example.com", secret: "API_KEY", header: "Authorization", prefix: "Bearer " });
const tracker = connector({ name: "tracker", hosts: ["tracker.example.com", "api.tracker.example.com"], scopes: ["issues:read", "projects:read"] });
export const reports = bot({ name: "reporter", scopes: ["messages:create", "chats:read"] });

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
  docs: "Пишет в чат число пунктов от бота и отмечает это заданием",
  callers: { ui: true },
  pachca: { bot: ["messages:create"], user: ["chats:read"] },
  calls: ["items.count", "items.tick"],
  args: { chat: v.number() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const n: number = await ctx.runQuery(internal.items.count, {});
    const chats = await ctx.pachca.user.chats.listChats({ query: { limit: 1 } });
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: args.chat, content: `Пунктов: ${n}` } } });
    await ctx.scheduler.runAfter(0, internal.items.tick, { n });
    return chats.data.length;
  },
});

export const digest = action({
  docs: "Пишет в чат от подключённого бота и возвращает название чата",
  callers: { ui: true },
  pachca: { as: { reporter: ["chats:read", "messages:create"] } },
  args: { chat: v.number() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const chat = await ctx.pachca.as(reports).chats.getChat({ path: { id: args.chat } });
    await ctx.pachca.as(reports).messages.createMessage({ body: { message: { entityId: args.chat, content: "Сводка готова" } } });
    return chat.data.name;
  },
});

export const count = internalQuery({
  docs: "Число пунктов",
  db: { read: ["items"] },
  args: {},
  handler: async (ctx) => (await ctx.db.query("items").collect()).length,
});

export const mark = internalMutation({
  docs: "Пункт из вебхука или задания",
  db: { write: ["lists", "items"] },
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const list = await ctx.db.insert("lists", { title: "hooks", owner: "hook" });
    await ctx.db.insert("items", { list, text: args.text, rank: 0, done: false });
  },
});

export const tick = internalAction({
  docs: "Отметка по расписанию",
  calls: ["items.mark"],
  args: { n: v.number() },
  handler: async (ctx, args): Promise<void> => {
    await ctx.runMutation(internal.items.mark, { text: `tick ${args.n}` });
  },
});

export const send = job({
  docs: "Отправляет пункты во внешний сервис",
  callers: { ui: true },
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
  calls: ["items.mark"],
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
  calls: ["items.mark"],
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.items.mark, { text: req.body });
  },
});

export const onMessage = pachcaEvent("message.new", {
  docs: "Отвечает на новое сообщение",
  pachca: { bot: ["messages:create"] },
  handler: async (ctx, event) => {
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content: "ok" } } });
  },
});
