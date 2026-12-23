import type { Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

type Runs = Ctx<{ db: { write: ["runs"] } }>;

export const today = () => new Date().toISOString().slice(0, 10);

/** Заводит работу модели: кто её начал и сколько ей можно. */
export const newRun = (ctx: Runs, kind: string, owner: string, limits: { maxAttempts: number; maxSteps: number; maxTokens: number }) =>
  ctx.db.insert("runs", { kind, owner, day: today(), attempts: 0, tokens: 0, ...limits });

/** Начинает попытку и отдаёт её пределы. null, если попытки или токены закончились. */
export async function attempt(ctx: Runs, id: Id<"runs">) {
  const run = await ctx.db.get("runs", id);
  if (!run || run.attempts >= run.maxAttempts || run.tokens >= run.maxTokens) return null;
  await ctx.db.patch("runs", id, { attempts: run.attempts + 1 });
  return { attempt: run.attempts + 1, limits: { maxSteps: run.maxSteps, maxTokens: run.maxTokens - run.tokens } };
}
