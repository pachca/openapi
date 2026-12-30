import { type Result, type AppFailure, err, ok, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee } from "./lib/access";
import { acquire, extend, release } from "./lib/locks";
import { readTemp, writeTemp } from "./lib/temp";

const REPEAT_MS = 10 * 60_000;

export const create = mutation({
  docs: "Заводит обращение. Такое же от того же сотрудника за 10 минут второй раз не заводит, а отдаёт номер первого",
  callers: { ui: true, api: true },
  db: { write: ["tickets", "temp"] },
  args: { subject: v.string() },
  returns: v.id("tickets"),
  handler: async (ctx, args): Promise<Result<Id<"tickets">, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const subject = args.subject.trim();
    if (!subject || subject.length > 200) return err({ code: "bad_subject", message: "Опишите обращение, до 200 символов" });
    const key = `ticket:${me.id}:${subject}`;
    const first = await readTemp(ctx, key);
    if (first !== null) return ok(Number(first) as Id<"tickets">);
    const idResult = await ctx.db.insert("tickets", { subject });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const writeTempResult = await writeTemp(ctx, key, String(id), Date.now() + REPEAT_MS);
    if (writeTempResult.isErr()) return err(writeTempResult.error);
    return ok(id);
  },
});

const HOLD_MS = 5 * 60_000;

const lost = () => err({ code: "lost", status: 409, message: "Обращение уже не за вами, возьмите его ещё раз" });

export const take = mutation({
  docs: "Берёт обращение в работу на пять минут, чтобы двое не отвечали одновременно. Отдаёт номер владения",
  callers: { ui: true },
  db: { read: ["tickets"], write: ["locks"] },
  args: { id: v.id("tickets") },
  handler: async (ctx, { id }): Promise<Result<number, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const ticket = await ctx.db.get("tickets", id).unwrapOr(null);
    if (!ticket) return err({ code: "not_found", status: 404, message: "Этого обращения уже нет" });
    if (ticket.answer) return err({ code: "answered", status: 409, message: "На обращение уже ответили" });
    const turnResult = await acquire(ctx, `ticket:${id}`, me.id, HOLD_MS);
    if (turnResult.isErr()) return err(turnResult.error);
    const turn = turnResult.value;
    if (turn === null) return err({ code: "busy", status: 409, message: "На обращение уже отвечает другой сотрудник" });
    return ok(turn);
  },
});

export const keep = mutation({
  docs: "Оставляет обращение за сотрудником ещё на пять минут",
  callers: { ui: true },
  db: { write: ["locks"] },
  args: { id: v.id("tickets"), turn: v.number() },
  handler: async (ctx, { id, turn }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const extendResult = await extend(ctx, { key: `ticket:${id}`, owner: me.id, turn }, HOLD_MS);
    if (extendResult.isErr()) return err(extendResult.error);
    if (!(extendResult.value)) return lost();
    return ok();
  },
});

export const leave = mutation({
  docs: "Отпускает обращение без ответа, чтобы его взял другой сотрудник",
  callers: { ui: true },
  db: { write: ["locks"] },
  args: { id: v.id("tickets"), turn: v.number() },
  handler: async (ctx, { id, turn }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const releaseResult = await release(ctx, { key: `ticket:${id}`, owner: me.id, turn });
    if (releaseResult.isErr()) return err(releaseResult.error); // если оно уже не за ним, отпускать нечего
    return ok();
  },
});

export const answer = mutation({
  docs: "Записывает ответ, если обращение всё ещё за сотрудником, и отпускает его",
  callers: { ui: true },
  db: { write: ["tickets", "locks"] },
  args: { id: v.id("tickets"), turn: v.number(), text: v.string() },
  handler: async (ctx, { id, turn, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const text = args.text.trim();
    if (!text || text.length > 4000) return err({ code: "bad_answer", message: "Напишите ответ, до 4000 символов" });
    const releaseResult = await release(ctx, { key: `ticket:${id}`, owner: me.id, turn });
    if (releaseResult.isErr()) return err(releaseResult.error);
    if (!(releaseResult.value)) return lost();
    const patchResult = await ctx.db.patch("tickets", id, { answer: text, answeredBy: me.id });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const holder = query({
  docs: "Кто отвечает на обращение и до какого момента, или null. Вместе с ответом текущее время сервера",
  callers: { ui: true },
  db: { read: ["locks"] },
  args: { id: v.id("tickets") },
  handler: async (ctx, { id }) => {
    const requireEmployeeResult = requireEmployee(ctx);
    if (requireEmployeeResult.isErr()) return err(requireEmployeeResult.error);
    const now = Date.now();
    const lock = await ctx.db.query("locks").withIndex("by_key", (q) => q.eq("key", `ticket:${id}`)).first().unwrapOr(null);
    return ok(lock && lock.until > now ? { owner: lock.owner, until: lock.until, now } : null);
  },
});
