import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const swaps = await ctx.db.query("swaps").withIndex("by_team", (q) => q.eq("team", team).eq("state", "open")).take(100).unwrapOr([]);
    const shifts = await Promise.all(swaps.map((x) => ctx.db.get("shifts", x.shift).unwrapOr(null)));
    const names = await membersOf(ctx, swaps.map((x) => x.from));
    const now = today();
    return ok(swaps
      .map((x, i) => ({ _id: x._id, shift: x.shift, from: shifts[i]!.from, to: shifts[i]!.to, userId: x.from, name: names.get(x.from)!.name, reason: x.reason }))
      .filter((x) => x.to >= now) // прошедшее дежурство уже не передать
      .sort((a, b) => a.from.localeCompare(b.from)));
  },
});

export const ask = mutation({
  docs: "Дежурный просит замену на своё дежурство: коллеги по команде увидят просьбу",
  callers: { ui: true },
  db: { write: ["swaps"], read: ["shifts"] },
  args: { shift: v.id("shifts"), reason: v.optional(v.string()) },
  handler: async (ctx, { shift: id, reason }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const shift = await ctx.db.get("shifts", id).unwrapOr(null);
    if (!shift || shift.userId !== me.id) return err({ code: "forbidden", status: 403, message: "Замену просит сам дежурный" });
    if (shift.to < today()) return err({ code: "past", status: 409, message: "Дежурство уже прошло" });
    const swaps = await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", id)).take(50).unwrapOr([]);
    if (swaps.some((x) => x.state === "open")) return err({ code: "asked", status: 409, message: "Замену уже ищут" });
    const insertResult = await ctx.db.insert("swaps", { shift: id, team: shift.team, from: me.id, state: "open", ...(reason?.trim() && { reason: reason.trim().slice(0, 300) }) });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const cancel = mutation({
  docs: "Отзывает свою просьбу о замене",
  callers: { ui: true },
  db: { write: ["swaps"] },
  args: { id: v.id("swaps") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const swap = await ctx.db.get("swaps", id).unwrapOr(null);
    if (!swap || swap.from !== me.id) return err({ code: "not_found", status: 404, message: "Просьба не найдена" });
    if (swap.state === "open") {
      const patchResult = await ctx.db.patch("swaps", id, { state: "canceled", closedAt: Date.now() });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});

/** Первый согласившийся забирает дежурство целиком. Мутации не идут вперемешку, поэтому второй получит отказ. */
export const take = mutation({
  docs: "Берёт дежурство коллеги, который просит замену, если в эти дни у берущего нет своего дежурства",
  callers: { ui: true },
  db: { write: ["swaps", "shifts"], read: ["members", "teams", "people"] },
  schedules: { bot: [internal.notify.tell] },
  args: { id: v.id("swaps") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const swap = await ctx.db.get("swaps", id).unwrapOr(null);
    if (!swap || swap.state === "canceled") return err({ code: "canceled", status: 409, message: "Просьбу отозвали" });
    if (swap.state === "taken") return err({ code: "taken", status: 409, message: "Дежурство уже взял другой коллега" });
    if (swap.from === me.id) return err({ code: "own", status: 409, message: "Это ваше дежурство" });
    if (!(await isMember(ctx, swap.team, me.id))) return err({ code: "not_member", status: 403, message: "Замену берут коллеги из этой команды" });
    const shift = (await ctx.db.get("shifts", swap.shift).unwrapOr(null))!;
    if (shift.to < today()) return err({ code: "past", status: 409, message: "Дежурство уже прошло" });
    const mine = await busy(ctx, me.id, shift);
    if (mine) return err({ code: "busy", status: 409, message: `В эти дни у вас своё дежурство: ${periodName(mine.from, mine.to)}` });
    // Резервный, который берёт дежурство сам, перестаёт быть резервным
    const patchResult = await ctx.db.patch("shifts", shift._id, { userId: me.id, ...(shift.backup === me.id && { backup: null }) });
    if (patchResult.isErr()) return err(patchResult.error);
    const patchResult2 = await ctx.db.patch("swaps", id, { state: "taken", takenBy: me.id, closedAt: Date.now() });
    if (patchResult2.isErr()) return err(patchResult2.error);
    const team = await ctx.db.get("teams", swap.team).unwrapOr(null);
    const name = (await membersOf(ctx, [me.id])).get(me.id)!.name;
    const content = `Замена нашлась. ${periodName(shift.from, shift.to)} в команде «${team?.name}» дежурит ${name}.`;
    const createResult = await ctx.schedules.create({ name: "Сообщить о замене", as: "bot", handler: internal.notify.tell, args: { userId: swap.from, content }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});
