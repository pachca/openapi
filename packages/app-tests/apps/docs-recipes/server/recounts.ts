import { ok, err, type Result, type AppFailure, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import { requireAdmin } from "./lib/access";
import { isGoing } from "./lib/runs";

const PORTION = 100;

export const run = job({
  docs: "Пересчитывает суммы заявок в рублях порциями",
  type: "mutation",
  args: { id: v.id("recounts") },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("portion", args),
  steps: {
    portion: {
      docs: "Пересчитывает порцию заявок и записывает, сколько готово",
      type: "mutation",
      db: { write: ["orders", "recounts"] },
      args: { id: v.id("recounts") },
      handler: async (ctx, { id }) => {
        const recount = await ctx.db.get("recounts", id).unwrapOr(null);
        if (recount?.state !== "running") return ok(null);
        // Номера растут, поэтому в индексе сначала заявки без номера, за ними с номерами прежних пересчётов, в конце с этим
        const rows = await ctx.db.query("orders").withIndex("by_recount").take(PORTION).unwrapOr([]);
        const left = rows.filter((order) => order.recount !== id);
        for (const order of left) {
          const patchResult = await ctx.db.patch("orders", order._id, { rub: Math.round(order.amount * recount.rate), recount: id });
          if (patchResult.isErr()) return err(patchResult.error);
        }
        const done = left.length < PORTION;
        const patchResult2 = await ctx.db.patch("recounts", id, { count: recount.count + left.length, state: done ? "done" : "running" });
        if (patchResult2.isErr()) return err(patchResult2.error);
        return done ? ok(null) : ctx.job.next("portion", { id });
      },
    },
  },
});

/** Ставит пересчёт в очередь и запоминает расписание: по нему видно, что работа не остановилась. */
async function plan(ctx: Ctx<{ db: { write: ["recounts"] }; schedules: { bot: [typeof internal.recounts.run] } }>, id: Id<"recounts">): Promise<Result<null, AppFailure>> {
  const scheduleResult = await ctx.schedules.create({ name: "Пересчёт в рублях", as: "bot", handler: internal.recounts.run, args: { id }, delay: 0 });
  if (scheduleResult.isErr()) return err(scheduleResult.error);
  const schedule = scheduleResult.value;
  const patchResult = await ctx.db.patch("recounts", id, { schedule });
  if (patchResult.isErr()) return err(patchResult.error);
  return ok();
}

export const start = mutation({
  docs: "Начинает пересчёт сумм в рублях по новому курсу. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  schedules: { bot: [internal.recounts.run] },
  args: { rate: v.number() },
  handler: async (ctx, { rate }): Promise<Result<null, AppFailure>> => {
    const requireAdminResult = requireAdmin(ctx);
    if (requireAdminResult.isErr()) return err(requireAdminResult.error);
    if (!(rate > 0)) return err({ code: "bad_rate", message: "Курс это число больше нуля" });
    const last = await ctx.db.query("recounts").order("desc").first().unwrapOr(null);
    if (await isGoing(ctx, last?.schedule)) return err({ code: "going", status: 409, message: "Пересчёт уже идёт" });
    const idResult = await ctx.db.insert("recounts", { rate, count: 0, state: "running" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const planResult = await plan(ctx, id);
    if (planResult.isErr()) return err(planResult.error);
    return ok();
  },
});

export const resume = mutation({
  docs: "Продолжает остановившийся пересчёт с того же места. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  schedules: { bot: [internal.recounts.run] },
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const requireAdminResult = requireAdmin(ctx);
    if (requireAdminResult.isErr()) return err(requireAdminResult.error);
    const last = await ctx.db.query("recounts").order("desc").first().unwrapOr(null);
    if (last?.state !== "running") return err({ code: "nothing", status: 409, message: "Продолжать нечего, начните пересчёт" });
    if (await isGoing(ctx, last.schedule)) return err({ code: "going", status: 409, message: "Пересчёт уже идёт" });
    const planResult = await plan(ctx, last._id);
    if (planResult.isErr()) return err(planResult.error);
    return ok();
  },
});

export const progress = query({
  docs: "Последний пересчёт: сколько заявок готово и идёт ли он. going false при state running значит, что он остановился",
  callers: { ui: true },
  db: { read: ["recounts", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const requireAdminResult = requireAdmin(ctx);
    if (requireAdminResult.isErr()) return err(requireAdminResult.error);
    const last = await ctx.db.query("recounts").order("desc").first().unwrapOr(null);
    return ok(last && { count: last.count, state: last.state, going: await isGoing(ctx, last.schedule) });
  },
});
