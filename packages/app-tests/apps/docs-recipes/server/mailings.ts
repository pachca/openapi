import { type Result, type AppFailure, err, ok, audience, PachcaError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { requireEmployee } from "./lib/access";
import { isGoing } from "./lib/runs";

export const approvers = audience({ name: "Согласуют рассылки", docs: "Проверяют текст и список адресатов и разрешают отправку" });

const MAX_USERS = 300;

/** Проверяет текст и список адресатов, убирает из списка повторы. */
function checked(text: string, users: string[]): Result<{ text: string; users: string[] }, AppFailure> {
  if (!text.trim() || text.length > 4000) return err({ code: "bad_text", message: "Напишите текст, до 4000 символов" });
  const unique = [...new Set(users)];
  if (unique.length === 0 || unique.length > MAX_USERS || unique.some((user) => !/^\d+$/.test(user))) {
    return err({ code: "bad_users", message: `Выберите от 1 до ${MAX_USERS} сотрудников` });
  }
  return ok({ text: text.trim(), users: unique });
}

export const create = mutation({
  docs: "Готовит рассылку и отдаёт её на согласование",
  callers: { ui: true },
  db: { write: ["mailings", "recipients"] },
  args: { text: v.string(), users: v.array(v.string()) },
  handler: async (ctx, args): Promise<Result<Id<"mailings">, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const checkedResult = checked(args.text, args.users);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { text, users } = checkedResult.value;
    const idResult = await ctx.db.insert("mailings", { author: me.id, text, revision: 1, state: "review" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const user of users) {
      const insertResult = await ctx.db.insert("recipients", { mailing: id, user, state: "waiting" });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok(id);
  },
});

export const edit = mutation({
  docs: "Меняет текст и список адресатов своей рассылки. Прежнее решение больше не действует, рассылка снова ждёт согласования",
  callers: { ui: true },
  db: { write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), revision: v.number(), text: v.string(), users: v.array(v.string()) },
  handler: async (ctx, { id, revision, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const mailing = await ctx.db.get("mailings", id).unwrapOr(null);
    if (mailing?.author !== me.id) return err({ code: "not_found", status: 404, message: "Рассылка не найдена" });
    if (mailing.revision !== revision) return err({ code: "changed", status: 409, message: "Рассылку уже поменяли, откройте её заново" });
    const checkedResult = checked(args.text, args.users);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { text, users } = checkedResult.value;
    const written = new Set<string>(); // сообщение ушло или могло уйти, второй раз эти сотрудники его не получат
    for (const row of await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id)).collect().unwrapOr([])) {
      if (row.state === "waiting" || row.state === "failed") {
        const deleteResult = await ctx.db.delete("recipients", row._id);
        if (deleteResult.isErr()) return err(deleteResult.error);
        continue;
      }
      written.add(row.user);
      // Ему могут отправлять прямо сейчас. Если сообщение не уйдёт, отметка не вернёт в очередь того, кого убрали из списка
      if (row.state === "sending") {
        const patchResult = await ctx.db.patch("recipients", row._id, { dropped: !users.includes(row.user) });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    for (const user of users) {
      if (!written.has(user)) {
        const insertResult = await ctx.db.insert("recipients", { mailing: id, user, state: "waiting" });
        if (insertResult.isErr()) return err(insertResult.error);
      }
    }
    const patchResult2 = await ctx.db.patch("mailings", id, { text, revision: revision + 1, state: "review", decidedBy: null, decidedAt: null });
    if (patchResult2.isErr()) return err(patchResult2.error);
    return ok();
  },
});

export const list = query({
  docs: "Свои рассылки сотрудника, а тому, кто согласует, ещё и чужие, которые ждут решения. Новые сверху",
  callers: { ui: true },
  db: { read: ["mailings", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const own = await ctx.db.query("mailings").withIndex("by_author", (q) => q.eq("author", me.id)).order("desc").take(30).unwrapOr([]);
    if (!me.audiences.includes("approvers")) return ok({ own: await withState(ctx, own), waiting: [] });
    const review = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "review")).order("desc").take(30).unwrapOr([]);
    const sending = await ctx.db.query("mailings").withIndex("by_state", (q) => q.eq("state", "sending")).order("desc").take(30).unwrapOr([]);
    const stopped = (await withState(ctx, sending)).filter((mailing) => mailing.state === "stopped");
    return ok({ own: await withState(ctx, own), waiting: [...stopped, ...review].filter((mailing) => mailing.author !== me.id) });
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
async function visible(ctx: Ctx<{ db: { read: ["mailings"] } }>, id: Id<"mailings">): Promise<Result<Mailing, AppFailure>> {
  const meResult = requireEmployee(ctx);
  if (meResult.isErr()) return err(meResult.error);
  const me = meResult.value;
  const mailing = await ctx.db.get("mailings", id).unwrapOr(null);
  if (!mailing || (mailing.author !== me.id && !me.audiences.includes("approvers"))) {
    return err({ code: "not_found", status: 404, message: "Рассылка не найдена" });
  }
  return ok(mailing);
}

export const get = query({
  docs: "Рассылка с адресатами. Видят автор и те, кто согласует",
  callers: { ui: true },
  db: { read: ["mailings", "recipients", "_scheduled"] },
  args: { id: v.id("mailings") },
  handler: async (ctx, { id }) => {
    const mailingResult = await visible(ctx, id);
    if (mailingResult.isErr()) return err(mailingResult.error);
    const mailing = mailingResult.value;
    const recipients = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id)).collect().unwrapOr([]);
    return ok({ ...mailing, state: await stateOf(ctx, mailing), recipients: recipients.map(({ user, state }) => ({ user, state })) });
  },
});

export const decide = mutation({
  docs: "Разрешает рассылку, и она сразу начинает уходить, или возвращает её автору. Так же продолжает остановленную. Свою рассылку согласовать нельзя",
  callers: { ui: true },
  audiences: [approvers],
  db: { read: ["_scheduled"], write: ["mailings"] },
  schedules: { bot: [internal.mailings.send] },
  args: { id: v.id("mailings"), revision: v.number(), approved: v.boolean() },
  handler: async (ctx, { id, revision, approved }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const mailing = await ctx.db.get("mailings", id).unwrapOr(null);
    if (!mailing) return err({ code: "not_found", status: 404, message: "Рассылка не найдена" });
    if (mailing.author === me.id) return err({ code: "own", status: 403, message: "Свою рассылку согласует другой сотрудник" });
    const state = await stateOf(ctx, mailing);
    if ((state !== "review" && state !== "stopped") || mailing.revision !== revision) {
      return err({ code: "changed", status: 409, message: "Рассылку поменяли или по ней уже решили, откройте её заново" });
    }
    const decision = { decidedBy: me.id, decidedAt: Date.now() };
    if (!approved) return ctx.db.patch("mailings", id, { state: "returned", ...decision });
    const scheduleResult = await ctx.schedules.create({ name: "Рассылка", as: "bot", handler: internal.mailings.send, args: { id, revision }, delay: 0 });
    if (scheduleResult.isErr()) return err(scheduleResult.error);
    const schedule = scheduleResult.value;
    const patchResult = await ctx.db.patch("mailings", id, { state: "sending", schedule, ...decision });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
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
          const nextResult = await ctx.runMutation(internal.mailings.claim, args);
          if (nextResult.isErr()) return err(nextResult.error);
          const next = nextResult.value;
          if (!next) return ok(null); // писать некому или нужно новое решение
          let outcome: { state: string; message?: number } | undefined;
          const createMessageResult = await ctx.pachca.bot.messages.createMessage({
            body: { message: { entityType: "user", entityId: Number(next.user), content: next.text } },
          });
          if (createMessageResult.isOk()) {
            outcome = { state: "sent", message: createMessageResult.value.data.id };
          } else {
            const e = createMessageResult.error;
            // На 429 сообщение точно не ушло. При обрыве или сбое оно могло дойти, такой адресат остаётся в sending
            if (e instanceof PachcaError && e.status < 500) outcome = { state: e.status === 429 ? "waiting" : "failed" };
          }
          if (outcome) {
            const runMutationResult = await ctx.runMutation(internal.mailings.settle, { id: next.id, ...outcome });
            if (runMutationResult.isErr()) return err(runMutationResult.error);
          }
          if (outcome && outcome.state !== "waiting") {
            misses = 0;
            continue;
          }
          misses++;
          if (misses >= MAX_MISSES && createMessageResult.isErr()) return err(createMessageResult.error); // рассылка остановилась, причина попадёт в журнал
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
    const mailing = await ctx.db.get("mailings", id).unwrapOr(null);
    if (mailing?.state !== "sending" || mailing.revision !== revision) return ok(null);
    const row = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id).eq("state", "waiting")).first().unwrapOr(null);
    if (!row) {
      const patchResult = await ctx.db.patch("mailings", id, { state: "done" });
      if (patchResult.isErr()) return err(patchResult.error);
      return ok(null);
    }
    const patchResult2 = await ctx.db.patch("recipients", row._id, { state: "sending" });
    if (patchResult2.isErr()) return err(patchResult2.error);
    return ok({ id: row._id, user: row.user, text: mailing.text });
  },
});

/** Записывает исход. Если сообщение не ушло, а адресата тем временем убрали из списка, строка больше не нужна. */
async function mark(
  ctx: Ctx<{ db: { write: ["recipients"] } }>,
  row: Doc<typeof schema, "recipients">,
  state: string,
  message?: number
): Promise<Result<null, AppFailure>> {
  if (row.dropped && state !== "sent") {
    const deleteResult = await ctx.db.delete("recipients", row._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
  } else {
    const patchResult = await ctx.db.patch("recipients", row._id, { state, message });
    if (patchResult.isErr()) return err(patchResult.error);
  }
  return ok();
}

export const settle = mutation({
  docs: "Записывает, что Пачка ответила по адресату: приняла сообщение, отказала или попросила подождать",
  db: { write: ["recipients"] },
  args: { id: v.id("recipients"), state: v.string(), message: v.optional(v.number()) },
  handler: async (ctx, { id, state, message }): Promise<Result<null, AppFailure>> => {
    const row = await ctx.db.get("recipients", id).unwrapOr(null);
    if (row) {
      const markResult = await mark(ctx, row, state, message);
      if (markResult.isErr()) return err(markResult.error);
    }
    return ok();
  },
});

export const resolve = mutation({
  docs: "Записывает со слов сотрудника, дошло ли сообщение тем, по кому исход неизвестен. Кому не дошло, вернётся в очередь и ждёт нового решения",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["mailings", "recipients"] },
  args: { id: v.id("mailings"), users: v.array(v.string()), delivered: v.boolean() },
  handler: async (ctx, { id, users, delivered }): Promise<Result<null, AppFailure>> => {
    const mailingResult = await visible(ctx, id);
    if (mailingResult.isErr()) return err(mailingResult.error);
    const mailing = mailingResult.value;
    if ((await stateOf(ctx, mailing)) === "sending") {
      return err({ code: "going", status: 409, message: "Рассылка ещё идёт. Дождитесь, пока она закончится или остановится" });
    }
    const unknown = await ctx.db.query("recipients").withIndex("by_state", (q) => q.eq("mailing", id).eq("state", "sending")).collect().unwrapOr([]);
    for (const row of unknown) {
      if (users.includes(row.user)) {
        const markResult = await mark(ctx, row, delivered ? "sent" : "waiting");
        if (markResult.isErr()) return err(markResult.error);
      }
    }
    // Законченную рассылку снова согласуют, остальные и так ждут решения
    if (!delivered && mailing.state === "done") {
      const patchResult = await ctx.db.patch("mailings", id, { state: "review", decidedBy: null, decidedAt: null });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
