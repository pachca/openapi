import { AppError, v, type Id } from "@pachca/app-sdk/server";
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
        const recount = await ctx.db.get("recounts", id);
        if (recount?.state !== "running") return null;
        // Номера растут, поэтому в индексе сначала заявки без номера, за ними с номерами прежних пересчётов, в конце с этим
        const rows = await ctx.db.query("orders").withIndex("by_recount").take(PORTION);
        const left = rows.filter((order) => order.recount !== id);
        for (const order of left) {
          await ctx.db.patch("orders", order._id, { rub: Math.round(order.amount * recount.rate), recount: id });
        }
        const done = left.length < PORTION;
        await ctx.db.patch("recounts", id, { count: recount.count + left.length, state: done ? "done" : "running" });
        return done ? null : ctx.job.next("portion", { id });
      },
    },
  },
});

/** Ставит пересчёт в очередь и запоминает расписание: по нему видно, что работа не остановилась. */
async function plan(ctx: Ctx<{ db: { write: ["recounts"] }; schedules: { bot: [typeof internal.recounts.run] } }>, id: Id<"recounts">): Promise<void> {
  const schedule = await ctx.schedules.create({ name: "Пересчёт в рублях", as: "bot", handler: internal.recounts.run, args: { id }, delay: 0 });
  await ctx.db.patch("recounts", id, { schedule });
}

export const start = mutation({
  docs: "Начинает пересчёт сумм в рублях по новому курсу. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  schedules: { bot: [internal.recounts.run] },
  args: { rate: v.number() },
  handler: async (ctx, { rate }): Promise<void> => {
    requireAdmin(ctx);
    if (!(rate > 0)) throw new AppError("Курс это число больше нуля", { code: "bad_rate" });
    const last = await ctx.db.query("recounts").order("desc").first();
    if (await isGoing(ctx, last?.schedule)) throw new AppError("Пересчёт уже идёт", { code: "going", status: 409 });
    const id = await ctx.db.insert("recounts", { rate, count: 0, state: "running" });
    await plan(ctx, id);
  },
});

export const resume = mutation({
  docs: "Продолжает остановившийся пересчёт с того же места. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  schedules: { bot: [internal.recounts.run] },
  args: {},
  handler: async (ctx): Promise<void> => {
    requireAdmin(ctx);
    const last = await ctx.db.query("recounts").order("desc").first();
    if (last?.state !== "running") throw new AppError("Продолжать нечего, начните пересчёт", { code: "nothing", status: 409 });
    if (await isGoing(ctx, last.schedule)) throw new AppError("Пересчёт уже идёт", { code: "going", status: 409 });
    await plan(ctx, last._id);
  },
});

export const progress = query({
  docs: "Последний пересчёт: сколько заявок готово и идёт ли он. going false при state running значит, что он остановился",
  callers: { ui: true },
  db: { read: ["recounts", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    requireAdmin(ctx);
    const last = await ctx.db.query("recounts").order("desc").first();
    return last && { count: last.count, state: last.state, going: await isGoing(ctx, last.schedule) };
  },
});
