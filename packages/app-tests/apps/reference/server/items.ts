import { ok, err, type Result, type AppFailure, audience, connection, connector, cron, v } from "@pachca/app-sdk/server";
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
      .collect().unwrapOr([]);
    return ok(items.map((i) => ({ text: i.text, rank: i.rank })));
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
    if (!ctx.actor) return err({ status: 401, code: "auth", message: "нужен пользователь" });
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
    const chatsResult = await ctx.pachca.user.chats.listChats({ query: { limit: 1 } });
    if (chatsResult.isErr()) return err(chatsResult.error);
    const chats = chatsResult.value;
    const rResult = await ctx.fetch(`https://api.example.com/search?q=${encodeURIComponent(args.q)}`);
    if (rResult.isErr()) return err(rResult.error);
    const r = rResult.value;
    return ok(r.status + chats.data.length);
  },
});

export const issues = action({
  docs: "Задачи сотрудника в трекере от его имени",
  callers: { ui: true },
  fetch: [tracker],
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const rResult = await ctx.fetch("https://api.tracker.example.com/v1/issues");
    if (rResult.isErr()) return err(rResult.error);
    const r = rResult.value;
    return ok(r.status);
  },
});

export const image = query({
  docs: "Адрес картинки пункта",
  callers: { ui: true },
  db: { read: ["items"] },
  files: "read",
  args: { id: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get("items", args.id).unwrapOr(null);
    return item?.image ? ctx.files.url(item.image) : ok(null);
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
    const nResult = await ctx.runQuery(internal.items.count, {});
    if (nResult.isErr()) return err(nResult.error);
    const n: number = nResult.value;
    const chatsResult = await ctx.pachca.user.chats.listChats({ query: { limit: 1 } });
    if (chatsResult.isErr()) return err(chatsResult.error);
    const chats = chatsResult.value;
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: args.chat, content: `Пунктов: ${n}` } } });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    const createResult = await ctx.schedules.create({ name: "Отметка о числе пунктов", as: "bot", handler: internal.items.tick, args: { n }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    const createResult2 = await ctx.schedules.create({ name: "Сверка с чатами", as: "user", handler: internal.items.compare, args: {}, cron: "0 6 * * 1" });
    if (createResult2.isErr()) return err(createResult2.error);
    return ok(chats.data.length);
  },
});

export const count = query({
  docs: "Число пунктов",
  db: { read: ["items"] },
  args: {},
  handler: async (ctx) => ok((await ctx.db.query("items").collect().unwrapOr([])).length),
});

export const mark = mutation({
  docs: "Пункт из вебхука или задания",
  db: { write: ["lists", "items"] },
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const listResult = await ctx.db.insert("lists", { title: "hooks", owner: "hook" });
    if (listResult.isErr()) return err(listResult.error);
    const list = listResult.value;
    const insertResult = await ctx.db.insert("items", { list, text: args.text, rank: 0, done: false });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const tick = job({
  docs: "Отметка по расписанию",
  type: "mutation",
  db: { write: ["lists", "items"] },
  args: { n: v.number() },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    const listResult = await ctx.db.insert("lists", { title: "ticks", owner: "bot" });
    if (listResult.isErr()) return err(listResult.error);
    const list = listResult.value;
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
    const listChatsResult = await ctx.pachca.user.chats.listChats({ query: { limit: 50 } });
    if (listChatsResult.isErr()) return err(listChatsResult.error);
    const { data } = listChatsResult.value;
    const nResult = await ctx.runQuery(internal.items.count, {});
    if (nResult.isErr()) return err(nResult.error);
    const n = nResult.value;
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
        const nResult = await ctx.runQuery(internal.items.count, {});
        if (nResult.isErr()) return err(nResult.error);
        const n = nResult.value;
        if (n === 0) return ok(0);
        return ctx.job.next("save", { diff: n - chats, item: ctx.job.call(internal.items.tick, { n }) });
      },
    },
    save: {
      docs: "Отмечает пункт сверки",
      type: "mutation",
      db: { write: ["items"] },
      args: { diff: v.number(), item: v.result(v.id("items")) },
      handler: async (ctx, { diff, item }) => {
        if (item.isErr()) return err(item.error);
        const patchResult = await ctx.db.patch("items", item.value, { rank: diff, done: diff === 0 });
        if (patchResult.isErr()) return err(patchResult.error);
        return ok(diff);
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
  handler: async (ctx) => {
    const listResult = await ctx.schedules.list();
    if (listResult.isErr()) return err(listResult.error);
    return ok(listResult.value.map(({ id, name, state }) => ({ id, name, state })));
  },
});

export const planArgs = query({
  docs: "Число пунктов, с которым запускается отметка",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const getResult = await ctx.schedules.get(args.id, internal.items.tick);
    if (getResult.isErr()) return err(getResult.error);
    return ok(getResult.value?.args.n ?? null);
  },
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
    const rResult = await ctx.fetch("https://api.example.com/send", { method: "POST", body: JSON.stringify(args) });
    if (rResult.isErr()) return err(rResult.error);
    const r = rResult.value;
    if (!r.ok) return err({ code: "send_failed", message: "не отправлено" });
    return ok({ id: String(r.status) });
  },
});

export const orders = webhook({
  docs: "Заказы магазина",
  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },
  id: { header: "X-Event-Id" },
  calls: [internal.items.mark],
  body: v.object({ order: v.object({ id: v.string() }), amount: v.number() }),
  verify: (req) => req.method === "GET" ? ok({ status: 200 as const, body: "ok" }) : ok(),
  reply: { body: { code: 0 } },
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.items.mark, { text: req.body.order.id });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const alerts = webhook({
  docs: "Оповещения мониторинга из внутренней сети",
  allow: ["10.0.0.0/8"],
  calls: [internal.items.mark],
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.items.mark, { text: req.body });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const onMessage = pachcaEvent({
  docs: "Отвечает на сообщение боту",
  match: { event: "message.new", addressing: ["mention", "direct", "reply"] },
  pachca: { bot: ["messages:create"] },
  handler: async (ctx, event) => {
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content: "ok" } } });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

export const onDone = pachcaEvent({
  docs: "Отмечает пункт по кнопке под сообщением",
  match: { event: "button.click", data: "done" },
  calls: [internal.items.mark],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.items.mark, { text: `done ${event.message_id}` });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});
