import { AppError, PachcaError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";

const DAY_ATTEMPTS = 20; // столько раз в день сотрудник может обратиться к модели
const LIMITS = { maxSteps: 6, maxTokens: 30_000 }; // обращений к модели на ответ и токенов, после которых новое не начнётся

/** Свой вопрос. Чужого для сотрудника нет. */
async function own(ctx: Ctx<{ db: { read: ["runs"] } }>, id: Id<"runs">) {
  const run = await ctx.db.get("runs", id);
  if (!run || run.owner !== ctx.actor?.id) throw new AppError("Ответа нет", { code: "not_found", status: 404 });
  return run;
}

const GOING: (string | undefined)[] = ["pending", "running"]; // ждёт очереди или выполняется

/** Состояние ответа и код, с которым он прервался. Пока срок запуска не подошёл, есть только расписание. */
async function progress(ctx: Ctx<{ db: { read: ["_schedules", "_scheduled"] } }>, schedule?: Id<"_schedules">): Promise<{ state?: string; code?: string }> {
  if (!schedule) return {};
  const launch = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("schedule", schedule)).order("desc").first();
  if (launch) return { state: launch.state, code: launch.errorCode };
  const plan = await ctx.db.get("_schedules", schedule);
  return { state: plan?.state === "active" ? "pending" : "canceled", code: plan?.pauseReason };
}

/** Пускает к модели: ответ готовится один, попыток в день не больше предела. Отдаёт сегодняшний день, по нему и считают. */
async function admit(ctx: Ctx<{ db: { read: ["runs", "_schedules", "_scheduled"] } }>, owner: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const runs = await ctx.db.query("runs").withIndex("by_owner", (q) => q.eq("owner", owner)).order("desc").take(DAY_ATTEMPTS);
  for (const run of runs) {
    if (!run.end && GOING.includes((await progress(ctx, run.schedule)).state)) {
      throw new AppError("Помощник ещё отвечает на прошлый вопрос", { code: "busy", status: 409 });
    }
  }
  const attempts = runs.reduce((sum, run) => (run.day === day ? sum + run.attempts : sum), 0);
  if (attempts >= DAY_ATTEMPTS) throw new AppError("На сегодня вопросы закончились", { code: "day_limit", status: 429 });
  return day;
}

/** Запускает ответ от имени сотрудника. Если он потеряет доступ или остановит запуск в настройках Пачки, ответ прервётся. */
function launch(ctx: Ctx<{ calls: ["vercel.answer"] }>, id: Id<"runs">): Promise<Id<"_schedules">> {
  const at = Date.now();
  return ctx.scheduler.create({ name: `answer:${id}:${at}`, title: "Ответ помощника", as: "user", run: internal.vercel.answer, args: { id }, at });
}

export const ask = mutation({
  docs: "Записывает вопрос и запускает ответ на него от имени сотрудника",
  callers: { ui: true },
  db: { read: ["_schedules", "_scheduled"], write: ["runs"] },
  calls: ["vercel.answer"],
  args: { question: v.string() },
  handler: async (ctx, { question }): Promise<Id<"runs">> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!question.trim() || question.length > 2000) throw new AppError("Напишите от 1 до 2000 символов", { code: "bad_question" });
    const owner = ctx.actor.id;
    const day = await admit(ctx, owner);
    const id = await ctx.db.insert("runs", { owner, day, question, text: "", tokens: 0, attempts: 1, ...LIMITS });
    await ctx.db.patch("runs", id, { schedule: await launch(ctx, id) });
    return id;
  },
});

export const again = mutation({
  docs: "Отвечает на свой вопрос заново, если прошлый ответ не закончился. Черновики, по которым не решили, убирает",
  callers: { ui: true },
  db: { read: ["_schedules", "_scheduled"], write: ["runs", "drafts"] },
  calls: ["vercel.answer"],
  args: { id: v.id("runs") },
  handler: async (ctx, { id }): Promise<void> => {
    const run = await own(ctx, id);
    if (run.end === "done") throw new AppError("Ответ уже готов", { code: "done", status: 409 });
    const day = await admit(ctx, run.owner);
    for (const draft of await ctx.db.query("drafts").withIndex("by_run", (q) => q.eq("run", id)).collect()) {
      if (draft.state === "waiting") await ctx.db.delete("drafts", draft._id);
    }
    const attempts = run.day === day ? run.attempts + 1 : 1;
    await ctx.db.patch("runs", id, { schedule: await launch(ctx, id), day, attempts, text: "", tokens: 0, ...LIMITS, end: null, stop: null, problem: null });
  },
});

export const stop = mutation({
  docs: "Останавливает свой ответ: ожидающий отменяет, а начатый прерывает в течение секунды",
  callers: { ui: true },
  db: { write: ["runs"] },
  calls: ["vercel.answer"], // убирает только запуск функции из calls
  args: { id: v.id("runs") },
  handler: async (ctx, { id }): Promise<void> => {
    const run = await own(ctx, id);
    if (run.end) return;
    if (run.schedule) await ctx.scheduler.remove(run.schedule); // начатый запуск идёт дальше, его прервёт отметка
    await ctx.db.patch("runs", id, { stop: true });
  },
});

const UNDECIDED = ["waiting", "failed"]; // сотрудник ещё решает: новый черновик или сообщение, которое не ушло

/** Состояние черновика. Если отправка закончилась и не записала исход, его видно по последней отметке. */
async function letterState(ctx: Ctx<{ db: { read: ["_scheduled"] } }>, { state, job }: Doc<typeof schema, "drafts">): Promise<string> {
  if (state !== "approved" && state !== "sending") return state;
  if (job && GOING.includes((await ctx.db.get("_scheduled", job))?.state)) return state;
  return state === "approved" ? "failed" : "unknown"; // без отметки sending в Пачку ничего не уходило
}

export const mine = query({
  docs: "Последние 20 вопросов сотрудника: ответы, черновики сообщений, их получатели и состояние запусков",
  callers: { ui: true },
  db: { read: ["runs", "drafts", "requests", "_schedules", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) return [];
    const { id: owner, role } = ctx.actor;
    const admin = role === "owner" || role === "admin"; // ошибку инструмента видит тот, кто может её исправить
    const runs = await ctx.db.query("runs").withIndex("by_owner", (q) => q.eq("owner", owner)).order("desc").take(20);
    return Promise.all(
      runs.reverse().map(async (run) => {
        const drafts = await ctx.db.query("drafts").withIndex("by_run", (q) => q.eq("run", run._id)).collect();
        const letters = drafts.map(async (draft) => {
          const state = await letterState(ctx, draft);
          const request = await ctx.db.get("requests", draft.request);
          // Пока не решили, получатель тот, кто исполнитель заявки сейчас. После решения он записан в черновике
          const to = request && UNDECIDED.includes(state) ? request : draft;
          const moved = to.assignee !== draft.assignee;
          return { ...draft, state, title: request?.title, assignee: to.assignee, assigneeName: to.assigneeName, moved };
        });
        return { ...run, problem: admin ? run.problem : undefined, ...(await progress(ctx, run.schedule)), drafts: await Promise.all(letters) };
      })
    );
  },
});

// #region loop
export const begin = internalQuery({
  docs: "Вопрос, его пределы и до пяти прошлых ответов того же сотрудника за день. null, если отвечать уже не нужно",
  db: { read: ["runs"] },
  args: { id: v.id("runs") },
  handler: async (ctx, { id }) => {
    const run = await ctx.db.get("runs", id);
    if (!run || run.stop) return null;
    const last = await ctx.db.query("runs").withIndex("by_owner", (q) => q.eq("owner", run.owner).eq("day", run.day)).order("desc").take(6);
    const past = last.filter((r) => r._id !== id && r.end === "done").reverse();
    const { question, maxSteps, maxTokens } = run;
    return { question, maxSteps, maxTokens, past: past.map(({ question, text }) => ({ question, text })) };
  },
});

export const going = internalQuery({
  docs: "Можно ли модели сделать следующее действие: ответ не остановили",
  db: { read: ["runs"] },
  args: { id: v.id("runs") },
  handler: async (ctx, { id }): Promise<boolean> => {
    const run = await ctx.db.get("runs", id);
    return !!run && !run.stop && !run.end;
  },
});

export const save = internalMutation({
  docs: "Сохраняет пришедший текст и расход. true, если сотрудник остановил ответ",
  db: { write: ["runs"] },
  args: { id: v.id("runs"), text: v.string(), tokens: v.number(), problem: v.optional(v.string()), end: v.optional(v.string()) },
  handler: async (ctx, { id, ...fields }): Promise<boolean> => {
    const run = await ctx.db.get("runs", id);
    if (!run) return true;
    if (fields.end || fields.text !== run.text || fields.tokens !== run.tokens) await ctx.db.patch("runs", id, fields);
    return run.stop === true;
  },
});
// #endregion

// #region tools
export const findRequests = internalQuery({
  docs: "Заявки сотрудника, от имени которого идёт ответ, до 20",
  db: { read: ["requests"] },
  args: { status: v.string() },
  handler: async (ctx, { status }) => {
    if (status !== "open" && status !== "closed") throw new AppError("Состояние бывает open или closed", { code: "bad_status" }); // это прочитает модель
    const owner = ctx.actor?.id; // чьи заявки, решает платформа, а не модель
    if (!owner) return [];
    const rows = await ctx.db.query("requests").withIndex("by_owner", (q) => q.eq("owner", owner).eq("status", status)).take(20);
    return rows.map(({ _id, title }) => ({ id: _id, title }));
  },
});

export const addDraft = internalMutation({
  docs: "Готовит сообщение исполнителю заявки. Повтор меняет черновик, пока по нему не решили",
  db: { read: ["runs", "requests"], write: ["drafts"] },
  args: { run: v.id("runs"), request: v.id("requests"), text: v.string() },
  handler: async (ctx, { run, request, text }): Promise<string> => {
    const { owner } = await own(ctx, run);
    const row = await ctx.db.get("requests", request);
    if (row?.owner !== owner) throw new AppError("Такой заявки нет", { code: "no_request", status: 404 });
    if (!text.trim() || text.length > 1000) throw new AppError("Нужен текст от 1 до 1000 символов", { code: "bad_text" });
    const old = await ctx.db.query("drafts").withIndex("by_run", (q) => q.eq("run", run).eq("request", request)).first();
    if (old && old.state !== "waiting") throw new AppError("По этой заявке сотрудник уже решил", { code: "decided", status: 409 });
    const letter = { text, assignee: row.assignee, assigneeName: row.assigneeName };
    if (old) await ctx.db.patch("drafts", old._id, letter);
    else await ctx.db.insert("drafts", { run, request, state: "waiting", ...letter });
    return "Черновик готов, его отправит сотрудник";
  },
});
// #endregion

// #region decision
export const decide = mutation({
  docs: "Отправляет сообщение из черновика исполнителю заявки или отклоняет его. Решает тот, кто задал вопрос",
  callers: { ui: true },
  db: { read: ["runs", "requests", "_scheduled"], write: ["drafts"] },
  calls: ["assistant.send"],
  args: { id: v.id("drafts"), text: v.string(), assignee: v.number(), approved: v.boolean() },
  handler: async (ctx, { id, text, assignee, approved }): Promise<void> => {
    const draft = await ctx.db.get("drafts", id);
    if (!draft) throw new AppError("Черновика нет", { code: "not_found", status: 404 });
    await own(ctx, draft.run);
    const request = await ctx.db.get("requests", draft.request);
    // Решение относится к тексту и получателю, которых сотрудник видел
    const seen = draft.text === text && request?.assignee === assignee;
    if (!request || !seen || !UNDECIDED.includes(await letterState(ctx, draft))) {
      throw new AppError("Черновик изменился, прочитайте его ещё раз", { code: "changed", status: 409 });
    }
    const { assigneeName } = request;
    await ctx.db.patch("drafts", id, { state: approved ? "approved" : "declined", assignee, assigneeName });
    if (!approved) return;
    const job = await ctx.scheduler.runAfter(0, internal.assistant.send, { id });
    await ctx.db.patch("drafts", id, { job });
  },
});

export const send = internalAction({
  docs: "Отправляет исполнителю заявки сообщение, которое разрешил сотрудник",
  pachca: { bot: ["messages:create"] },
  calls: ["assistant.claim", "assistant.settle"],
  args: { id: v.id("drafts") },
  handler: async (ctx, { id }): Promise<void> => {
    const letter = await ctx.runMutation(internal.assistant.claim, { id });
    if (!letter) return;
    let message: number;
    try {
      const { data } = await ctx.pachca.bot.messages.createMessage({
        body: { message: { entityType: "user", entityId: letter.assignee, content: letter.text } },
      });
      message = data.id;
    } catch (e) {
      // Пачка отказала: сообщение точно не ушло. После обрыва или сбоя оно могло дойти, поэтому сами второй раз не шлём
      const refused = e instanceof PachcaError && e.status < 500;
      await ctx.runMutation(internal.assistant.settle, { id, state: refused ? "failed" : "unknown" });
      throw e;
    }
    await ctx.runMutation(internal.assistant.settle, { id, state: "sent", message });
  },
});

export const claim = internalMutation({
  docs: "Отмечает черновик до отправки и отдаёт, кому и что писать. null, если решения нет, сообщение уже отправляли или исполнитель сменился",
  db: { read: ["requests"], write: ["drafts"] },
  args: { id: v.id("drafts") },
  handler: async (ctx, { id }) => {
    const draft = await ctx.db.get("drafts", id);
    const request = draft && (await ctx.db.get("requests", draft.request));
    if (draft?.state !== "approved" || !request) return null;
    const moved = request.assignee !== draft.assignee; // исполнитель сменился, нужно новое решение
    await ctx.db.patch("drafts", id, { state: moved ? "waiting" : "sending" });
    return moved ? null : { assignee: draft.assignee, text: draft.text };
  },
});

export const settle = internalMutation({
  docs: "Записывает исход отправки",
  db: { write: ["drafts"] },
  args: { id: v.id("drafts"), state: v.string(), message: v.optional(v.number()) },
  handler: async (ctx, { id, state, message }): Promise<void> => ctx.db.patch("drafts", id, { state, message }),
});
// #endregion
