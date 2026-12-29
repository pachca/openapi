import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";

const ROUND_MS = 20_000;

export const start = mutation({
  docs: "Начинает раунд на 20 секунд",
  callers: { ui: true },
  db: { write: ["rounds"] },
  schedules: { bot: [internal.rounds.finish] },
  args: {},
  handler: async (ctx) => {
    const endsAt = Date.now() + ROUND_MS;
    const idResult = await ctx.db.insert("rounds", { endsAt, answers: 0, done: false });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const createResult = await ctx.schedules.create({ name: "Закрыть раунд", as: "bot", handler: internal.rounds.finish, args: { id }, at: endsAt });
    if (createResult.isErr()) return err(createResult.error);
    return ok(id);
  },
});

export const current = query({
  docs: "Последний раунд и время сервера для отсчёта",
  callers: { ui: true },
  db: { read: ["rounds"] },
  args: {},
  handler: async (ctx) => {
    const round = await ctx.db.query("rounds").order("desc").first().unwrapOr(null);
    return ok(round && { id: round._id, endsAt: round.endsAt, done: round.done, now: Date.now() });
  },
});

export const answer = mutation({
  docs: "Принимает ответ, пока раунд идёт",
  callers: { ui: true },
  db: { write: ["rounds"] },
  args: { id: v.id("rounds") },
  handler: async (ctx, { id }) => {
    const round = await ctx.db.get("rounds", id).unwrapOr(null);
    if (!round || Date.now() > round.endsAt) return err({ code: "late", status: 409, message: "Время вышло" });
    const patchResult = await ctx.db.patch("rounds", id, { answers: round.answers + 1 });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const finish = job({
  docs: "Закрывает раунд, когда время вышло",
  type: "mutation",
  db: { write: ["rounds"] },
  args: { id: v.id("rounds") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const patchResult = await ctx.db.patch("rounds", id, { done: true });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});
