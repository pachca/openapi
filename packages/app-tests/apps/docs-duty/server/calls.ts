import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { employee } from "./lib/access";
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
    employee(ctx.actor);
    const call = await ctx.db.query("calls").withIndex("by_team", (q) => q.eq("team", team)).order("desc").first();
    if (!call || Date.now() - call._creationTime > SHOWN_MS) return null;
    const names = await membersOf(ctx, [call.by, call.duty, ...(call.backup ? [call.backup] : []), ...(call.takenBy ? [call.takenBy] : [])]);
    const name = (userId?: string) => (userId ? names.get(userId)!.name : undefined);
    return {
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
    };
  },
});

export const call = mutation({
  docs: "Зовёт дежурного команды, чьё дежурство идёт сейчас: бот пишет ему в личные сообщения, а через 15 минут без ответа зовёт резервного",
  callers: { ui: true },
  db: { read: ["shifts"], write: ["calls"] },
  scheduler: { bot: ["notify.page", "calls.escalate"] },
  args: { team: v.id("teams"), reason: v.string() },
  handler: async (ctx, { team, reason }): Promise<Id<"calls">> => {
    const me = employee(ctx.actor);
    const text = reason.trim();
    if (!text || text.length > 500) throw new AppError("Напишите, что случилось, до 500 символов", { code: "bad_reason" });
    const shift = await current(ctx, team);
    if (!shift) throw new AppError("Сейчас в команде никто не дежурит", { code: "no_duty", status: 409 });
    if (shift.userId === me.id) throw new AppError("Сейчас дежурите вы", { code: "own", status: 409 });
    const id = await ctx.db.insert("calls", { team, by: me.id, reason: text, duty: shift.userId, backup: shift.backup, state: "waiting" });
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.page, args: { id, backup: false } });
    await ctx.db.patch("calls", id, { job: await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: WAIT_MS, handler: internal.calls.escalate, args: { id } }) });
    return id;
  },
});

/** Дежурный молчит: вызов уходит резервному, а тот, кто позвал, узнаёт об этом. */
export const escalate = mutation({
  docs: "Передаёт вызов резервному, если дежурный не ответил за 15 минут",
  db: { write: ["calls"], read: ["people"] },
  scheduler: { bot: ["notify.page", "notify.tell"] },
  args: { id: v.id("calls") },
  handler: async (ctx, { id }): Promise<void> => {
    const call = await ctx.db.get("calls", id);
    if (!call || call.state !== "waiting") return;
    await ctx.db.patch("calls", id, { state: "escalated", escalatedAt: Date.now(), job: null });
    const names = await membersOf(ctx, [call.duty, ...(call.backup ? [call.backup] : [])]);
    const silent = `${names.get(call.duty)!.name} молчит 15 минут.`;
    if (call.backup) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.page, args: { id, backup: true } });
    const content = call.backup ? `${silent} Вызов ушёл резервному: ${names.get(call.backup)!.name}.` : `${silent} Резервного у дежурства нет, позвоните коллегам сами.`;
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.tell, args: { userId: call.by, content } });
  },
});

/** Нажали «Беру». Брать может дежурный, а после передачи и резервный: кто первый, тот и отвечает. */
export const take = mutation({
  docs: "Записывает, кто взял вызов, и сообщает тому, кто звал",
  db: { write: ["calls"], read: ["people"] },
  scheduler: { bot: ["notify.tell"] }, // отменяет передачу резервному
  args: { id: v.id("calls"), userId: v.string() },
  handler: async (ctx, { id, userId }): Promise<{ outcome: "taken" | "late" | "foreign"; name?: string }> => {
    const call = await ctx.db.get("calls", id);
    if (!call || (userId !== call.duty && userId !== call.backup)) return { outcome: "foreign" };
    if (call.takenBy) return { outcome: "late", name: (await membersOf(ctx, [call.takenBy])).get(call.takenBy)!.name };
    if (userId === call.backup && call.state !== "escalated") return { outcome: "foreign" }; // резервного ещё не звали
    if (call.job) await ctx.scheduler.cancel(call.job);
    await ctx.db.patch("calls", id, { state: "taken", takenBy: userId, takenAt: Date.now(), job: null });
    const name = (await membersOf(ctx, [userId])).get(userId)!.name;
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.notify.tell, args: { userId: call.by, content: `Вызов принят, отвечает ${name}` } });
    return { outcome: "taken", name };
  },
});

export const byId = query({
  docs: "Вызов с названием команды и именами: для сообщения бота",
  db: { read: ["calls", "teams", "people"] },
  args: { id: v.id("calls") },
  handler: async (ctx, { id }) => {
    const call = await ctx.db.get("calls", id);
    if (!call) return null;
    const team = await ctx.db.get("teams", call.team);
    const names = await membersOf(ctx, [call.by, call.duty]);
    return { ...call, teamName: team?.name ?? "Команда", byName: names.get(call.by)!.name, dutyName: names.get(call.duty)!.name };
  },
});
