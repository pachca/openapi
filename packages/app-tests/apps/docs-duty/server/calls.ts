import { err, ok, type Result, type AppFailure, PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { employee } from "./lib/access";
import { sendNote, sendPage } from "./notify";
import { membersOf } from "./people";
import { current } from "./shifts";

/** Сколько ждать ответа дежурного, прежде чем звать резервного. */
const WAIT_MS = 15 * 60_000;
/** Сколько вызов виден над графиком. */
const SHOWN_MS = 12 * 3_600_000;

export const latest = query({
  docs: "Последний вызов дежурного в команде за 12 часов: кто позвал, зачем и чем кончилось",
  callers: { ui: true },
  db: { read: ["calls", "people"] },
  args: { team: v.id("teams") },
  handler: async (ctx, { team }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const call = await ctx.db.query("calls").withIndex("by_team", (q) => q.eq("team", team)).order("desc").first().unwrapOr(null);
    if (!call || Date.now() - call._creationTime > SHOWN_MS) return ok(null);
    const names = await membersOf(ctx, [call.by, call.duty, ...(call.backup ? [call.backup] : []), ...(call.takenBy ? [call.takenBy] : [])]);
    const name = (userId?: string) => (userId ? names.get(userId)!.name : undefined);
    return ok({
      _id: call._id,
      at: call._creationTime,
      reason: call.reason,
      state: call.state,
      by: { name: name(call.by)!, src: names.get(call.by)!.src },
      duty: { name: name(call.duty)!, src: names.get(call.duty)!.src },
      backup: call.backup ? { name: name(call.backup)!, src: names.get(call.backup)!.src } : undefined,
      takenBy: name(call.takenBy),
      takenByBackup: call.takenBy !== undefined && call.takenBy === call.backup,
      takenAt: call.takenAt,
      escalatedAt: call.escalatedAt,
      // Через сколько вызов уйдёт резерву: экран считает минуты сам
      escalatesAt: call.state === "waiting" ? call._creationTime + WAIT_MS : undefined,
    });
  },
});

export const call = mutation({
  docs: "Зовёт дежурного команды, чьё дежурство идёт сейчас: бот пишет ему в личные сообщения, а через 15 минут без ответа зовёт резервного",
  callers: { ui: true },
  db: { read: ["shifts"], write: ["calls"] },
  schedules: { bot: [internal.notify.page, internal.calls.escalate] },
  args: { team: v.id("teams"), reason: v.string() },
  handler: async (ctx, { team, reason }): Promise<Result<Id<"calls">, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const text = reason.trim();
    if (!text || text.length > 500) return err({ code: "bad_reason", message: "Напишите, что случилось, до 500 символов" });
    const shift = await current(ctx, team);
    if (!shift) return err({ code: "no_duty", status: 409, message: "Сейчас в команде никто не дежурит" });
    if (shift.userId === me.id) return err({ code: "own", status: 409, message: "Сейчас дежурите вы" });
    const idResult = await ctx.db.insert("calls", { team, by: me.id, reason: text, duty: shift.userId, backup: shift.backup, state: "waiting" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const createResult = await ctx.schedules.create({ name: "Позвать дежурного", as: "bot", handler: internal.notify.page, args: { id }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    const transferResult = await ctx.schedules.create({ name: "Передать вызов резервному", as: "bot", handler: internal.calls.escalate, args: { id }, delay: WAIT_MS });
    if (transferResult.isErr()) return err(transferResult.error);
    const transfer = transferResult.value;
    const patchResult = await ctx.db.patch("calls", id, { transfer });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok(id);
  },
});

/** Дежурный молчит: вызов уходит резервному, а тот, кто позвал, узнаёт об этом. */
export const escalate = job({
  docs: "Передаёт вызов резервному, если дежурный не ответил за 15 минут, и пишет тому, кто звал",
  type: "mutation",
  db: { write: ["calls"], read: ["people"] },
  args: { id: v.id("calls") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const call = await ctx.db.get("calls", id).unwrapOr(null);
    if (!call || call.state !== "waiting") return ok(null);
    const patchResult = await ctx.db.patch("calls", id, { state: "escalated", escalatedAt: Date.now(), transfer: null });
    if (patchResult.isErr()) return err(patchResult.error);
    const names = await membersOf(ctx, [call.duty, ...(call.backup ? [call.backup] : [])]);
    const silent = `${names.get(call.duty)!.name} молчит 15 минут.`;
    if (!call.backup) return ctx.job.next("tell", { userId: call.by, content: `${silent} Резервного у дежурства нет, позвоните коллегам.` });
    return ctx.job.next("page", { id, by: call.by, silent, backupName: names.get(call.backup)!.name });
  },
  steps: {
    page: {
      docs: "Пишет резервному о вызове с кнопкой «Беру»",
      type: "action",
      pachca: { bot: ["messages:create"] },
      calls: [internal.calls.byId],
      args: { id: v.id("calls"), by: v.string(), silent: v.string(), backupName: v.string() },
      handler: async (ctx, { id, by, silent, backupName }) => {
        let content = `${silent} Вызов ушёл резервному: ${backupName}.`;
        const callResult = await ctx.runQuery(internal.calls.byId, { id });
        if (callResult.isErr()) return err(callResult.error);
        const call = callResult.value;
        if (call) {
          const sent = await sendPage(ctx, call, true);
          if (sent.isErr()) {
            if (!(sent.error instanceof PachcaError)) return err(sent.error);
            content = `${silent} Резервному (${backupName}) написать не удалось, позвоните коллегам.`;
          }
        }
        return ctx.job.next("tell", { userId: by, content });
      },
    },
    tell: {
      docs: "Сообщает тому, кто звал, что стало с вызовом",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { userId: v.string(), content: v.string() },
      handler: async (ctx, { userId, content }) => {
        const sendNoteResult = await sendNote(ctx, userId, content);
        if (sendNoteResult.isErr()) return err(sendNoteResult.error);
        return ok(null);
      },
    },
  },
});

/** Нажали «Беру». Брать может дежурный, а после передачи и резервный: кто первый, тот и отвечает. */
export const take = mutation({
  docs: "Записывает, кто взял вызов, и сообщает тому, кто звал",
  db: { write: ["calls"], read: ["people"] },
  schedules: { bot: [internal.notify.tell] },
  args: { id: v.id("calls"), userId: v.string() },
  handler: async (ctx, { id, userId }): Promise<Result<{ outcome: "taken" | "late" | "foreign"; name?: string }, AppFailure>> => {
    const call = await ctx.db.get("calls", id).unwrapOr(null);
    if (!call || (userId !== call.duty && userId !== call.backup)) return ok({ outcome: "foreign" });
    if (call.takenBy) return ok({ outcome: "late", name: (await membersOf(ctx, [call.takenBy])).get(call.takenBy)!.name });
    if (userId === call.backup && call.state !== "escalated") return ok({ outcome: "foreign" }); // резервного ещё не звали
    if (call.transfer) {
      const cancelResult = await ctx.schedules.cancel(call.transfer);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const patchResult = await ctx.db.patch("calls", id, { state: "taken", takenBy: userId, takenAt: Date.now(), transfer: null });
    if (patchResult.isErr()) return err(patchResult.error);
    const name = (await membersOf(ctx, [userId])).get(userId)!.name;
    const createResult = await ctx.schedules.create({ name: "Сообщить о вызове", as: "bot", handler: internal.notify.tell, args: { userId: call.by, content: `Вызов принят, отвечает ${name}` }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok({ outcome: "taken", name });
  },
});

export const byId = query({
  docs: "Вызов с названием команды и именами: для сообщения бота",
  db: { read: ["calls", "teams", "people"] },
  args: { id: v.id("calls") },
  handler: async (ctx, { id }) => {
    const call = await ctx.db.get("calls", id).unwrapOr(null);
    if (!call) return ok(null);
    const team = await ctx.db.get("teams", call.team).unwrapOr(null);
    const names = await membersOf(ctx, [call.by, call.duty]);
    return ok({ ...call, teamName: team?.name ?? "Команда", byName: names.get(call.by)!.name, dutyName: names.get(call.duty)!.name });
  },
});
