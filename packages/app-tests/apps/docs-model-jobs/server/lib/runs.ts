import type { Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

type Runs = Ctx<{ db: { write: ["runs"] } }>;

export const today = () => new Date().toISOString().slice(0, 10);

/** Сколько таких работ уже начато за день. Считает до `max`. */
export const countRuns = async (ctx: Runs, { kind, owner, day = today() }: { kind: string; owner: string; day?: string }, max: number) =>
  (await ctx.db.query("runs").withIndex("by_owner", (q) => q.eq("owner", owner).eq("kind", kind).eq("day", day)).take(max)).length;

/** Заводит работу модели: кто её начал и сколько ей можно. */
export const newRun = (ctx: Runs, run: { kind: string; owner: string; day?: string; maxAttempts: number; maxSteps: number; maxTokens: number }) =>
  ctx.db.insert("runs", { day: today(), attempts: 0, tokens: 0, ...run });

/** Начинает попытку и отдаёт её пределы. null, если попытки или токены закончились. */
export async function attempt(ctx: Runs, id: Id<"runs">) {
  const run = await ctx.db.get("runs", id);
  if (!run || run.attempts >= run.maxAttempts || run.tokens >= run.maxTokens) return null;
  await ctx.db.patch("runs", id, { attempts: run.attempts + 1 });
  return { attempt: run.attempts + 1, limits: { maxSteps: run.maxSteps, maxTokens: run.maxTokens - run.tokens } };
}
