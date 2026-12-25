import { AppError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { requireAdmin } from "./lib/access";

const PORTION = 100;

/** Ставит следующую порцию и запоминает её номер: по нему видно, что пересчёт не остановился. */
async function plan(ctx: Ctx<{ db: { write: ["recounts"] }; scheduler: { bot: ["recounts.step"] } }>, id: Id<"recounts">): Promise<void> {
  const job = await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.recounts.step, args: { id } });
  await ctx.db.patch("recounts", id, { job });
}

/** Идёт ли пересчёт: он не закончен, и следующая порция ждёт очереди. */
async function isGoing(ctx: Ctx<{ db: { read: ["_scheduled"] } }>, recount: Doc<typeof schema, "recounts">): Promise<boolean> {
  if (recount.state !== "running" || !recount.job) return false;
  const job = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", recount.job!)).first();
  return job?.state === "pending";
}

export const step = mutation({
  docs: "Пересчитывает порцию заявок, записывает, сколько готово, и ставит следующую порцию",
  db: { write: ["orders", "recounts"] },
  scheduler: { bot: ["recounts.step"] },
  args: { id: v.id("recounts") },
  handler: async (ctx, { id }): Promise<void> => {
    const recount = await ctx.db.get("recounts", id);
    if (recount?.state !== "running") return;
    // Номера растут, поэтому в индексе сначала заявки без номера, за ними с номерами прежних пересчётов, в конце с этим
    const rows = await ctx.db.query("orders").withIndex("by_recount").take(PORTION);
    const left = rows.filter((order) => order.recount !== id);
    for (const order of left) {
      await ctx.db.patch("orders", order._id, { rub: Math.round(order.amount * recount.rate), recount: id });
    }
    const done = left.length < PORTION;
    await ctx.db.patch("recounts", id, { count: recount.count + left.length, state: done ? "done" : "running" });
    if (!done) await plan(ctx, id);
  },
});

export const start = mutation({
  docs: "Начинает пересчёт сумм в рублях по новому курсу. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  scheduler: { bot: ["recounts.step"] },
  args: { rate: v.number() },
  handler: async (ctx, { rate }): Promise<void> => {
    requireAdmin(ctx);
    if (!(rate > 0)) throw new AppError("Курс это число больше нуля", { code: "bad_rate" });
    const last = await ctx.db.query("recounts").order("desc").first();
    if (last && (await isGoing(ctx, last))) throw new AppError("Пересчёт уже идёт", { code: "going", status: 409 });
    const id = await ctx.db.insert("recounts", { rate, count: 0, state: "running" });
    await plan(ctx, id);
  },
});

export const resume = mutation({
  docs: "Продолжает остановившийся пересчёт с того же места. Запускает администратор",
  callers: { ui: true },
  db: { read: ["_scheduled"], write: ["recounts"] },
  scheduler: { bot: ["recounts.step"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    requireAdmin(ctx);
    const last = await ctx.db.query("recounts").order("desc").first();
    if (last?.state !== "running") throw new AppError("Продолжать нечего, начните пересчёт", { code: "nothing", status: 409 });
    if (await isGoing(ctx, last)) throw new AppError("Пересчёт уже идёт", { code: "going", status: 409 });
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
    return last && { count: last.count, state: last.state, going: await isGoing(ctx, last) };
  },
});
