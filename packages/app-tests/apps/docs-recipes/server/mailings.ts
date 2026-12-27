import { AppError, audience, PachcaError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { requireEmployee } from "./lib/access";
import { isGoing } from "./lib/runs";

export const approvers = audience({ name: "Согласуют рассылки", docs: "Проверяют текст и список адресатов и разрешают отправку" });

const MAX_USERS = 300;

/** Проверяет текст и список адресатов, убирает из списка повторы. */
function checked(text: string, users: string[]): { text: string; users: string[] } {
  if (!text.trim() || text.length > 4000) throw new AppError("Напишите текст, до 4000 символов", { code: "bad_text" });
  const unique = [...new Set(users)];
  if (unique.length === 0 || unique.length > MAX_USERS || unique.some((user) => !/^\d+$/.test(user))) {
    throw new AppError(`Выберите от 1 до ${MAX_USERS} сотрудников`, { code: "bad_users" });
  }
  return { text: text.trim(), users: unique };
}

export const create = mutation({
  docs: "Готовит рассылку и отдаёт её на согласование",
  callers: { ui: true },
  db: { write: ["mailings", "recipients"] },
  args: { text: v.string(), users: v.array(v.string()) },
  handler: async (ctx, args): Promise<Id<"mailings">> => {
    const me = requireEmployee(ctx);
    const { text, users } = checked(args.text, args.users);
    const id = await ctx.db.insert("mailings", { author: me.id, text, revision: 1, state: "review" });
    for (const user of users) await ctx.db.insert("recipients", { mailing: id, user, state: "waiting" });
    return id;
  },
});

export const edit = mutation({
  docs: "Меняет текст и список адресатов своей рассылки. Прежнее решение больше не действует, рассылка снова ждёт согласования",
  callers: { ui: true },
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), revision: v.number(), text: v.string(), users: v.array(v.string()) },
  handler: async (ctx, { id, revision, ...args }): Promise<void> => {
    const me = requireEmployee(ctx);
    const mailing = await ctx.db.get("mailings", id);
    if (mailing?.author !== me.id) throw new AppError("Рассылка не найдена", { code: "not_found", status: 404 });
    if (mailing.revision !== revision) throw new AppError("Рассылку уже поменяли, откройте её заново", { code: "changed", status: 409 });
    const { text, users } = checked(args.text, args.users);
    const written = new Set<string>(); // сообщение ушло или могло уйти, второй раз эти сотрудники его не получат
    for (const row of await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id)).collect()) {
      if (row.state === "waiting" || row.state === "failed") {
        await ctx.db.delete("recipients", row._id);
        continue;
      }
      written.add(row.user);
      // Ему могут отправлять прямо сейчас. Если сообщение не уйдёт, отметка не вернёт в очередь того, кого убрали из списка
      if (row.state === "sending") await ctx.db.patch("recipients", row._id, { dropped: !users.includes(row.user) });
    }
    for (const user of users) {
      if (!written.has(user)) await ctx.db.insert("recipients", { mailing: id, user, state: "waiting" });
    }
    await ctx.db.patch("mailings", id, { text, revision: revision + 1, state: "review", decidedBy: null, decidedAt: null });
  },
});

export const list = query({
  docs: "Свои рассылки сотрудника, а тому, кто согласует, ещё и чужие, которые ждут решения. Новые сверху",
  callers: { ui: true },
  db: { read: ["mailings", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const me = requireEmployee(ctx);
    const own = await ctx.db.query("mailings").withIndex("by_author", (q) => q.eq("author", me.id)).order("desc").take(30);
    if (!me.audiences.includes("approvers")) return { own: await withState(ctx, own), waiting: [] };
    const review = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "review")).order("desc").take(30);
    const sending = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "sending")).order("desc").take(30);
    const stopped = (await withState(ctx, sending)).filter((mailing) => mailing.state === "stopped");
    return { own: await withState(ctx, own), waiting: [...stopped, ...review].filter((mailing) => mailing.author !== me.id) };
  },
});

type Mailing = Doc<typeof schema, "mailings">;

/** Состояние рассылки. stopped: её разрешили, но отправка упала или не уложилась в срок, и сама уже не продолжится. */
async function stateOf(ctx: Ctx<{ db: { read: ["_scheduled"] } }>, mailing: Mailing): Promise<string> {
  return mailing.state === "sending" && !(await isGoing(ctx, mailing.schedule)) ? "stopped" : mailing.state;
}

const withState = (ctx: Ctx<{ db: { read: ["_scheduled"] } }>, mailings: Mailing[]): Promise<Mailing[]> =>
  Promise.all(mailings.map(async (mailing) => ({ ...mailing, state: await stateOf(ctx, mailing) })));

/** Рассылка для её автора и для тех, кто согласует. Остальным отказ, как будто её нет. */
async function visible(ctx: Ctx<{ db: { read: ["mailings"] } }>, id: Id<"mailings">): Promise<Mailing> {
  const me = requireEmployee(ctx);
  const mailing = await ctx.db.get("mailings", id);
  if (!mailing || (mailing.author !== me.id && !me.audiences.includes("approvers"))) {
    throw new AppError("Рассылка не найдена", { code: "not_found", status: 404 });
  }
  return mailing;
}

export const get = query({
  docs: "Рассылка с адресатами. Видят автор и те, кто согласует",
  callers: { ui: true },
  db: { read: ["mailings", "recipients", "_scheduled"] },
  args: { id: v.id("mailings") },
  handler: async (ctx, { id }) => {
    const mailing = await visible(ctx, id);
    const recipients = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id)).collect();
    return { ...mailing, state: await stateOf(ctx, mailing), recipients: recipients.map(({ user, state }) => ({ user, state })) };
  },
});

export const decide = mutation({
  docs: "Разрешает рассылку, и она сразу начинает уходить, или возвращает её автору. Так же продолжает остановленную. Свою рассылку согласовать нельзя",
  callers: { ui: true },
  audiences: [approvers],
  db: { read: ["_scheduled"], write: ["mailings"] },
  schedules: { bot: [internal.mailings.send] },
  args: { id: v.id("mailings"), revision: v.number(), approved: v.boolean() },
  handler: async (ctx, { id, revision, approved }): Promise<void> => {
    const me = requireEmployee(ctx);
    const mailing = await ctx.db.get("mailings", id);
    if (!mailing) throw new AppError("Рассылка не найдена", { code: "not_found", status: 404 });
    if (mailing.author === me.id) throw new AppError("Свою рассылку согласует другой сотрудник", { code: "own", status: 403 });
    const state = await stateOf(ctx, mailing);
    if ((state !== "review" && state !== "stopped") || mailing.revision !== revision) {
      throw new AppError("Рассылку поменяли или по ней уже решили, откройте её заново", { code: "changed", status: 409 });
    }
    const decision = { decidedBy: me.id, decidedAt: Date.now() };
    if (!approved) return ctx.db.patch("mailings", id, { state: "returned", ...decision });
    const schedule = await ctx.schedules.create({ name: "Рассылка", as: "bot", handler: internal.mailings.send, args: { id, revision }, delay: 0 });
    await ctx.db.patch("mailings", id, { state: "sending", schedule, ...decision });
  },
});

const PORTION = 10;
const NEXT_MS = 5_000;
const PAUSE_MS = 60_000;
const MAX_MISSES = 3;

export const send = job({
  docs: "Отправляет разрешённую рассылку порциями по десять личных сообщений от бота",
  type: "action",
  args: { id: v.id("mailings"), revision: v.number() },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("portion", { ...args, misses: 0 }),
  steps: {
    portion: {
      docs: "Отправляет порцию и записывает исход каждого сообщения. После неудачи ждёт, после трёх подряд останавливает рассылку",
      type: "action",
      pachca: { bot: ["messages:create"] },
      calls: [internal.mailings.claim, internal.mailings.settle],
      args: { id: v.id("mailings"), revision: v.number(), misses: v.number() }, // misses: неудачи подряд
      handler: async (ctx, { misses, ...args }) => {
        for (let i = 0; i < PORTION; i++) {
          const next = await ctx.runMutation(internal.mailings.claim, args);
          if (!next) return null; // писать некому или нужно новое решение
          let outcome: { state: string; message?: number } | undefined;
          let failure: unknown;
          try {
            const { data } = await ctx.pachca.bot.messages.createMessage({
              body: { message: { entityType: "user", entityId: Number(next.user), content: next.text } },
            });
            outcome = { state: "sent", message: data.id };
          } catch (e) {
            failure = e;
            // На 429 сообщение точно не ушло. При обрыве или сбое оно могло дойти, такой адресат остаётся в sending
            if (e instanceof PachcaError && e.status < 500) outcome = { state: e.status === 429 ? "waiting" : "failed" };
          }
          if (outcome) await ctx.runMutation(internal.mailings.settle, { id: next.id, ...outcome });
          if (outcome && outcome.state !== "waiting") {
            misses = 0;
            continue;
          }
          misses++;
          if (misses >= MAX_MISSES) throw failure; // рассылка остановилась, причина попадёт в журнал
          return ctx.job.next("portion", { ...args, misses }, { delay: PAUSE_MS * misses });
        }
        return ctx.job.next("portion", { ...args, misses }, { delay: NEXT_MS });
      },
    },
  },
});

export const claim = mutation({
  docs: "Отмечает следующего адресата до отправки и отдаёт, кому и что писать. null, если писать некому или нужно новое решение",
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), revision: v.number() },
  handler: async (ctx, { id, revision }) => {
    const mailing = await ctx.db.get("mailings", id);
    if (mailing?.state !== "sending" || mailing.revision !== revision) return null;
    const row = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id).eq("state", "waiting")).first();
    if (!row) {
      await ctx.db.patch("mailings", id, { state: "done" });
      return null;
    }
    await ctx.db.patch("recipients", row._id, { state: "sending" });
    return { id: row._id, user: row.user, text: mailing.text };
  },
});

/** Записывает исход. Если сообщение не ушло, а адресата тем временем убрали из списка, строка больше не нужна. */
async function mark(
  ctx: Ctx<{ db: { write: ["recipients"] } }>,
  row: Doc<typeof schema, "recipients">,
  state: string,
  message?: number
): Promise<void> {
  if (row.dropped && state !== "sent") await ctx.db.delete("recipients", row._id);
  else await ctx.db.patch("recipients", row._id, { state, message });
}

export const settle = mutation({
  docs: "Записывает, что Пачка ответила по адресату: приняла сообщение, отказала или попросила подождать",
  db: { write: ["recipients"] },
  args: { id: v.id("recipients"), state: v.string(), message: v.optional(v.number()) },
  handler: async (ctx, { id, state, message }): Promise<void> => {
    const row = await ctx.db.get("recipients", id);
    if (row) await mark(ctx, row, state, message);
  },
});

export const resolve = mutation({
  docs: "Записывает со слов сотрудника, дошло ли сообщение тем, по кому исход неизвестен. Кому не дошло, вернётся в очередь и ждёт нового решения",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), users: v.array(v.string()), delivered: v.boolean() },
  handler: async (ctx, { id, users, delivered }): Promise<void> => {
    const mailing = await visible(ctx, id);
    if ((await stateOf(ctx, mailing)) === "sending") {
      throw new AppError("Рассылка ещё идёт. Дождитесь, пока она закончится или остановится", { code: "going", status: 409 });
    }
    const unknown = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id).eq("state", "sending")).collect();
    for (const row of unknown) {
      if (users.includes(row.user)) await mark(ctx, row, delivered ? "sent" : "waiting");
    }
    // Законченную рассылку снова согласуют, остальные и так ждут решения
    if (!delivered && mailing.state === "done") await ctx.db.patch("mailings", id, { state: "review", decidedBy: null, decidedAt: null });
  },
});
