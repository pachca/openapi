import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { today } from "../shared/dates";
import { periodName } from "../shared/shifts";
import { employee } from "./lib/access";
import { membersOf } from "./people";
import { busy } from "./shifts";
import { isMember } from "./teams";

export const open = query({
  docs: "Кто в команде ищет замену и на какие дни",
  callers: { ui: true },
  db: { read: ["swaps", "shifts", "people"] },
  args: { team: v.id("teams") },
  handler: async (ctx, { team }) => {
    employee(ctx.actor);
    const swaps = await ctx.db.query("swaps").withIndex("by_team", (q) => q.eq("team", team).eq("state", "open")).take(100);
    const shifts = await Promise.all(swaps.map((x) => ctx.db.get("shifts", x.shift)));
    const names = await membersOf(ctx, swaps.map((x) => x.from));
    const now = today();
    return swaps
      .map((x, i) => ({ _id: x._id, shift: x.shift, from: shifts[i]!.from, to: shifts[i]!.to, userId: x.from, name: names.get(x.from)!.name, reason: x.reason }))
      .filter((x) => x.to >= now) // прошедшее дежурство уже не передать
      .sort((a, b) => a.from.localeCompare(b.from));
  },
});

export const ask = mutation({
  docs: "Дежурный просит замену на своё дежурство: коллеги по команде увидят просьбу",
  callers: { ui: true },
  db: { write: ["swaps"], read: ["shifts"] },
  args: { shift: v.id("shifts"), reason: v.optional(v.string()) },
  handler: async (ctx, { shift: id, reason }): Promise<void> => {
    const me = employee(ctx.actor);
    const shift = await ctx.db.get("shifts", id);
    if (!shift || shift.userId !== me.id) throw new AppError("Замену просит сам дежурный", { code: "forbidden", status: 403 });
    if (shift.to < today()) throw new AppError("Дежурство уже прошло", { code: "past", status: 409 });
    const swaps = await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", id)).take(50);
    if (swaps.some((x) => x.state === "open")) throw new AppError("Замену уже ищут", { code: "asked", status: 409 });
    await ctx.db.insert("swaps", { shift: id, team: shift.team, from: me.id, state: "open", ...(reason?.trim() && { reason: reason.trim().slice(0, 300) }) });
  },
});

export const cancel = mutation({
  docs: "Отзывает свою просьбу о замене",
  callers: { ui: true },
  db: { write: ["swaps"] },
  args: { id: v.id("swaps") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const swap = await ctx.db.get("swaps", id);
    if (!swap || swap.from !== me.id) throw new AppError("Просьба не найдена", { code: "not_found", status: 404 });
    if (swap.state === "open") await ctx.db.patch("swaps", id, { state: "canceled", closedAt: Date.now() });
  },
});

/** Первый согласившийся забирает дежурство целиком. Мутации не идут вперемешку, поэтому второй получит отказ. */
export const take = mutation({
  docs: "Берёт дежурство коллеги, который просит замену, если в эти дни у берущего нет своего дежурства",
  callers: { ui: true },
  db: { write: ["swaps", "shifts"], read: ["members", "teams", "people"] },
  schedules: { bot: [internal.notify.tell] },
  args: { id: v.id("swaps") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const swap = await ctx.db.get("swaps", id);
    if (!swap || swap.state === "canceled") throw new AppError("Просьбу отозвали", { code: "canceled", status: 409 });
    if (swap.state === "taken") throw new AppError("Дежурство уже взял другой коллега", { code: "taken", status: 409 });
    if (swap.from === me.id) throw new AppError("Это ваше дежурство", { code: "own", status: 409 });
    if (!(await isMember(ctx, swap.team, me.id))) throw new AppError("Замену берут коллеги из этой команды", { code: "not_member", status: 403 });
    const shift = (await ctx.db.get("shifts", swap.shift))!;
    if (shift.to < today()) throw new AppError("Дежурство уже прошло", { code: "past", status: 409 });
    const mine = await busy(ctx, me.id, shift);
    if (mine) throw new AppError(`В эти дни у вас своё дежурство: ${periodName(mine.from, mine.to)}`, { code: "busy", status: 409 });
    // Резервный, который берёт дежурство сам, перестаёт быть резервным
    await ctx.db.patch("shifts", shift._id, { userId: me.id, ...(shift.backup === me.id && { backup: null }) });
    await ctx.db.patch("swaps", id, { state: "taken", takenBy: me.id, closedAt: Date.now() });
    const team = await ctx.db.get("teams", swap.team);
    const name = (await membersOf(ctx, [me.id])).get(me.id)!.name;
    const content = `Замена нашлась. ${periodName(shift.from, shift.to)} в команде «${team?.name}» дежурит ${name}.`;
    await ctx.schedules.create({ name: "Сообщить о замене", as: "bot", handler: internal.notify.tell, args: { userId: swap.from, content }, delay: 0 });
  },
});
