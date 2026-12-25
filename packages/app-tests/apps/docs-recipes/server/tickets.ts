import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee } from "./lib/access";
import { acquire, extend, release } from "./lib/locks";
import { readTemp, writeTemp } from "./lib/temp";

const REPEAT_MS = 10 * 60_000;

export const create = mutation({
  docs: "Заводит обращение. Такое же от того же сотрудника за 10 минут второй раз не заводит, а отдаёт номер первого",
  callers: { ui: true, api: true },
  db: { read: ["_scheduled"], write: ["tickets", "temp", "sweeps"] },
  scheduler: { bot: ["cleanup.sweep"] },
  args: { subject: v.string() },
  returns: v.id("tickets"),
  handler: async (ctx, args): Promise<Id<"tickets">> => {
    const me = requireEmployee(ctx);
    const subject = args.subject.trim();
    if (!subject || subject.length > 200) throw new AppError("Опишите обращение, до 200 символов", { code: "bad_subject" });
    const key = `ticket:${me.id}:${subject}`;
    const first = await readTemp(ctx, key);
    if (first !== null) return Number(first) as Id<"tickets">;
    const id = await ctx.db.insert("tickets", { subject });
    await writeTemp(ctx, key, String(id), Date.now() + REPEAT_MS);
    return id;
  },
});

const HOLD_MS = 5 * 60_000;

const lost = () => new AppError("Обращение уже не за вами, возьмите его ещё раз", { code: "lost", status: 409 });

export const take = mutation({
  docs: "Берёт обращение в работу на пять минут, чтобы двое не отвечали одновременно. Отдаёт номер владения",
  callers: { ui: true },
  db: { read: ["tickets"], write: ["locks"] },
  args: { id: v.id("tickets") },
  handler: async (ctx, { id }): Promise<number> => {
    const me = requireEmployee(ctx);
    const ticket = await ctx.db.get("tickets", id);
    if (!ticket) throw new AppError("Этого обращения уже нет", { code: "not_found", status: 404 });
    if (ticket.answer) throw new AppError("На обращение уже ответили", { code: "answered", status: 409 });
    const turn = await acquire(ctx, `ticket:${id}`, me.id, HOLD_MS);
    if (turn === null) throw new AppError("На обращение уже отвечает другой сотрудник", { code: "busy", status: 409 });
    return turn;
  },
});

export const keep = mutation({
  docs: "Оставляет обращение за сотрудником ещё на пять минут",
  callers: { ui: true },
  db: { write: ["locks"] },
  args: { id: v.id("tickets"), turn: v.number() },
  handler: async (ctx, { id, turn }): Promise<void> => {
    const me = requireEmployee(ctx);
    if (!(await extend(ctx, { key: `ticket:${id}`, owner: me.id, turn }, HOLD_MS))) throw lost();
  },
});

export const leave = mutation({
  docs: "Отпускает обращение без ответа, чтобы его взял другой сотрудник",
  callers: { ui: true },
  db: { write: ["locks"] },
  args: { id: v.id("tickets"), turn: v.number() },
  handler: async (ctx, { id, turn }): Promise<void> => {
    const me = requireEmployee(ctx);
    await release(ctx, { key: `ticket:${id}`, owner: me.id, turn }); // если оно уже не за ним, отпускать нечего
  },
});

export const answer = mutation({
  docs: "Записывает ответ, если обращение всё ещё за сотрудником, и отпускает его",
  callers: { ui: true },
  db: { write: ["tickets", "locks"] },
  args: { id: v.id("tickets"), turn: v.number(), text: v.string() },
  handler: async (ctx, { id, turn, ...args }): Promise<void> => {
    const me = requireEmployee(ctx);
    const text = args.text.trim();
    if (!text || text.length > 4000) throw new AppError("Напишите ответ, до 4000 символов", { code: "bad_answer" });
    if (!(await release(ctx, { key: `ticket:${id}`, owner: me.id, turn }))) throw lost();
    await ctx.db.patch("tickets", id, { answer: text, answeredBy: me.id });
  },
});

export const holder = query({
  docs: "Кто отвечает на обращение и до какого момента, или null. Вместе с ответом текущее время сервера",
  callers: { ui: true },
  db: { read: ["locks"] },
  args: { id: v.id("tickets") },
  handler: async (ctx, { id }) => {
    requireEmployee(ctx);
    const now = Date.now();
    const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", `ticket:${id}`)).first();
    return lock && lock.until > now ? { owner: lock.owner, until: lock.until, now } : null;
  },
});
