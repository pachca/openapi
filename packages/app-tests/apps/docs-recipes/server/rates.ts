import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { api, internal } from "../_generated/api";
import { action, mutation, query } from "../_generated/server";
import { requireEmployee } from "./lib/access";
import { countUp, readTemp, writeTemp } from "./lib/temp";

const HOUR = 3_600_000;
const HOURLY_LIMIT = 60; // столько запросов в час разрешает тариф сервиса

export const current = query({
  docs: "Сохранённый курс валюты или null, если его нет или он старше часа",
  callers: { ui: true },
  db: { read: ["temp"] },
  args: { currency: v.string() },
  handler: async (ctx, { currency }): Promise<Result<number | null, AppFailure>> => {
    const requireEmployeeResult = requireEmployee(ctx);
    if (requireEmployeeResult.isErr()) return err(requireEmployeeResult.error);
    const saved = await readTemp(ctx, `rate:${currency}`);
    return ok(saved === null ? null : Number(saved));
  },
});

export const refresh = action({
  docs: "Отдаёт сохранённый курс, пока он свежий, иначе спрашивает сервис и сохраняет ответ на час",
  callers: { ui: true },
  fetch: ["api.example.com"],
  calls: [api.rates.current, internal.rates.spend, internal.rates.save],
  args: { currency: v.string() },
  handler: async (ctx, { currency }): Promise<Result<number, AppFailure>> => {
    const requireEmployeeResult = requireEmployee(ctx);
    if (requireEmployeeResult.isErr()) return err(requireEmployeeResult.error);
    if (!/^[A-Z]{3}$/.test(currency)) return err({ code: "bad_currency", message: "Код валюты это три латинские буквы, например USD" });
    const savedResult = await ctx.runQuery(api.rates.current, { currency });
    if (savedResult.isErr()) return err(savedResult.error);
    const saved = savedResult.value;
    if (saved !== null) return ok(saved);
    const runMutationResult = await ctx.runMutation(internal.rates.spend, {});
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    if (!(runMutationResult.value)) {
      return err({ code: "rates_limit", status: 429, message: "Запросы к сервису курсов на этот час кончились, попробуйте позже" });
    }
    const resResult = await ctx.fetch(`https://api.example.com/rates/${currency}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "rates_down", message: "Сервис курсов не ответил, повторите через минуту" });
    const { rate } = (await res.json()) as { rate: number };
    const runMutationResult2 = await ctx.runMutation(internal.rates.save, { currency, rate });
    if (runMutationResult2.isErr()) return err(runMutationResult2.error);
    return ok(rate);
  },
});

export const save = mutation({
  docs: "Сохраняет курс валюты на час",
  db: { write: ["temp"] },
  args: { currency: v.string(), rate: v.number() },
  handler: async (ctx, { currency, rate }): Promise<Result<null, AppFailure>> => {
    const writeTempResult = await writeTemp(ctx, `rate:${currency}`, String(rate), Date.now() + HOUR);
    if (writeTempResult.isErr()) return err(writeTempResult.error);
    return ok();
  },
});

export const spend = mutation({
  docs: "Засчитывает запрос к сервису курсов. false, если предел этого часа исчерпан",
  db: { write: ["temp"] },
  args: {},
  handler: async (ctx): Promise<Result<boolean, AppFailure>> => countUp(ctx, "rates:requests", HOURLY_LIMIT, HOUR),
});
