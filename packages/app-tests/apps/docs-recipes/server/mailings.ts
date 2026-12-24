import { AppError, audience, PachcaError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { requireEmployee } from "./lib/access";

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
    const id = await ctx.db.insert("mailings", { author: me.id, text, revision: 1, state: "review", misses: 0 });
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
  db: { read: ["mailings"] },
  args: {},
  handler: async (ctx) => {
    const me = requireEmployee(ctx);
    const own = await ctx.db.query("mailings").withIndex("by_author", (q) => q.eq("author", me.id)).order("desc").take(30);
    if (!me.audiences.includes("approvers")) return { own, waiting: [] };
    const review = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "review")).order("desc").take(30);
    const stopped = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "stopped")).order("desc").take(30);
    return { own, waiting: [...stopped, ...review].filter((mailing) => mailing.author !== me.id) };
  },
});

/** Рассылка для её автора и для тех, кто согласует. Остальным отказ, как будто её нет. */
async function visible(ctx: Ctx<{ db: { read: ["mailings"] } }>, id: Id<"mailings">): Promise<Doc<typeof schema, "mailings">> {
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
  db: { read: ["mailings", "recipients"] },
  args: { id: v.id("mailings") },
  handler: async (ctx, { id }) => {
    const mailing = await visible(ctx, id);
    const recipients = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id)).collect();
    return { ...mailing, recipients: recipients.map(({ user, state }) => ({ user, state })) };
  },
});

export const decide = mutation({
  docs: "Разрешает рассылку, и она сразу начинает уходить, или возвращает её автору. Так же продолжает остановленную. Свою рассылку согласовать нельзя",
  callers: { ui: true },
  audiences: [approvers],
  db: { write: ["mailings"] },
  calls: ["mailings.portion"],
  args: { id: v.id("mailings"), revision: v.number(), approved: v.boolean() },
  handler: async (ctx, { id, revision, approved }): Promise<void> => {
    const me = requireEmployee(ctx);
    const mailing = await ctx.db.get("mailings", id);
    if (!mailing) throw new AppError("Рассылка не найдена", { code: "not_found", status: 404 });
    if (mailing.author === me.id) throw new AppError("Свою рассылку согласует другой сотрудник", { code: "own", status: 403 });
    if ((mailing.state !== "review" && mailing.state !== "stopped") || mailing.revision !== revision) {
      throw new AppError("Рассылку поменяли или по ней уже решили, откройте её заново", { code: "changed", status: 409 });
    }
    const state = approved ? "sending" : "returned";
    // pausedUntil остаётся: раньше срока, который назвала Пачка, и раньше конца паузы не пишем и после нового решения
    await ctx.db.patch("mailings", id, { state, decidedBy: me.id, decidedAt: Date.now(), misses: 0 });
    if (approved) await ctx.scheduler.runAfter(0, internal.mailings.portion, { id, revision });
  },
});

const PORTION = 10;
const NEXT_MS = 5_000;
const PAUSE_MS = 60_000;
const MAX_MISSES = 3;
/** Дольше минуты Пачка просит ждать, когда повторы не помогут: исчерпан суточный предел сообщений или отправка остановлена. */
const MAX_WAIT_S = 60;

export const portion = internalMutation({
  docs: "Ставит отправку порции и следующую порцию через пять секунд. После неудачи ждёт. Останавливает рассылку после трёх неудач подряд или если Пачка просит ждать дольше минуты. Когда писать больше некому, закрывает её",
  db: { read: ["recipients"], write: ["mailings"] },
  calls: ["mailings.portion", "mailings.deliver"],
  args: { id: v.id("mailings"), revision: v.number() },
  handler: async (ctx, args): Promise<void> => {
    const mailing = await ctx.db.get("mailings", args.id);
    if (mailing?.state !== "sending" || mailing.revision !== args.revision) return; // поменяли, нужно новое решение
    const next = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", args.id).eq("state", "waiting")).first();
    if (!next) return ctx.db.patch("mailings", args.id, { state: "done" });
    if (mailing.misses >= MAX_MISSES) return ctx.db.patch("mailings", args.id, { state: "stopped" });
    if (mailing.pausedUntil && mailing.pausedUntil > Date.now()) {
      await ctx.scheduler.runAt(mailing.pausedUntil, internal.mailings.portion, args);
      return;
    }
    await ctx.scheduler.runAfter(NEXT_MS, internal.mailings.portion, args); // сначала продолжение
    await ctx.scheduler.runAfter(0, internal.mailings.deliver, args); // потом отправка
  },
});

export const deliver = internalAction({
  docs: "Отправляет до десяти личных сообщений от бота и записывает исход каждого",
  pachca: { bot: ["messages:create"] },
  calls: ["mailings.claim", "mailings.settle"],
  args: { id: v.id("mailings"), revision: v.number() },
  handler: async (ctx, args): Promise<void> => {
    for (let i = 0; i < PORTION; i++) {
      const next = await ctx.runMutation(internal.mailings.claim, args);
      if (!next) return;
      let outcome: { state: string; message?: number; retryAfter?: number };
      try {
        const { data } = await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(next.user), content: next.text } },
        });
        outcome = { state: "sent", message: data.id };
      } catch (e) {
        // Обрыв или сбой: сообщение могло дойти. Адресат остаётся в sending, порция закончена, причина попадёт в журнал
        if (!(e instanceof PachcaError) || e.status >= 500) throw e;
        outcome = e.status === 429 ? { state: "waiting", retryAfter: e.retryAfter } : { state: "failed" };
      }
      await ctx.runMutation(internal.mailings.settle, { id: next.id, ...outcome });
      if (outcome.state === "waiting") return; // Пачка просит подождать, порция закончена
    }
  },
});

export const claim = internalMutation({
  docs: "Отмечает следующего адресата до отправки и отдаёт, кому и что писать. null, если некому или нужно новое решение",
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), revision: v.number() },
  handler: async (ctx, { id, revision }) => {
    const mailing = await ctx.db.get("mailings", id);
    if (mailing?.state !== "sending" || mailing.revision !== revision) return null;
    const row = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id).eq("state", "waiting")).first();
    if (!row) return null;
    await ctx.db.patch("recipients", row._id, { state: "sending" });
    // Неудачу и паузу после неё записываем заранее, ответ Пачки их снимет. Так они останутся, даже если оборвётся само задание
    const misses = mailing.misses + 1;
    await ctx.db.patch("mailings", id, { misses, pausedUntil: Date.now() + PAUSE_MS * misses });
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

export const settle = internalMutation({
  docs: "Записывает, что Пачка ответила по адресату: приняла сообщение, отказала или попросила подождать и сколько",
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("recipients"), state: v.string(), message: v.optional(v.number()), retryAfter: v.optional(v.number()) },
  handler: async (ctx, { id, state, message, retryAfter }): Promise<void> => {
    const row = await ctx.db.get("recipients", id);
    if (!row) return;
    await mark(ctx, row, state, message);
    if (state !== "waiting") return ctx.db.patch("mailings", row.mailing, { misses: 0, pausedUntil: null });
    if (retryAfter === undefined) return; // срока Пачка не назвала, остаётся пауза, которую записал claim
    await ctx.db.patch("mailings", row.mailing, { pausedUntil: Date.now() + retryAfter * 1000 });
    // Повторы не помогут: следующая порция остановит рассылку, как после трёх неудач
    if (retryAfter > MAX_WAIT_S) await ctx.db.patch("mailings", row.mailing, { misses: MAX_MISSES });
  },
});

export const resolve = mutation({
  docs: "Записывает со слов сотрудника, дошло ли сообщение тем, по кому исход неизвестен. Кому не дошло, вернётся в очередь и ждёт нового решения",
  callers: { ui: true },
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), users: v.array(v.string()), delivered: v.boolean() },
  handler: async (ctx, { id, users, delivered }): Promise<void> => {
    const mailing = await visible(ctx, id);
    if (mailing.state === "sending") {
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
