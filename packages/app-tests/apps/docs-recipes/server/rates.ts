import { AppError, v } from "@pachca/app-sdk/server";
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
  handler: async (ctx, { currency }): Promise<number | null> => {
    requireEmployee(ctx);
    const saved = await readTemp(ctx, `rate:${currency}`);
    return saved === null ? null : Number(saved);
  },
});

export const refresh = action({
  docs: "Отдаёт сохранённый курс, пока он свежий, иначе спрашивает сервис и сохраняет ответ на час",
  callers: { ui: true },
  fetch: ["api.example.com"],
  calls: ["rates.current", "rates.spend", "rates.save"],
  args: { currency: v.string() },
  handler: async (ctx, { currency }): Promise<number> => {
    requireEmployee(ctx);
    if (!/^[A-Z]{3}$/.test(currency)) throw new AppError("Код валюты это три латинские буквы, например USD", { code: "bad_currency" });
    const saved = await ctx.runQuery(api.rates.current, { currency });
    if (saved !== null) return saved;
    if (!(await ctx.runMutation(internal.rates.spend, {}))) {
      throw new AppError("Запросы к сервису курсов на этот час кончились, попробуйте позже", { code: "rates_limit", status: 429 });
    }
    const res = await ctx.fetch(`https://api.example.com/rates/${currency}`);
    if (!res.ok) throw new AppError("Сервис курсов не ответил, повторите через минуту", { code: "rates_down" });
    const { rate } = (await res.json()) as { rate: number };
    await ctx.runMutation(internal.rates.save, { currency, rate });
    return rate;
  },
});

export const save = mutation({
  docs: "Сохраняет курс валюты на час",
  db: { read: ["_scheduled"], write: ["temp", "sweeps"] },
  scheduler: { bot: ["cleanup.sweep"] },
  args: { currency: v.string(), rate: v.number() },
  handler: async (ctx, { currency, rate }): Promise<void> => {
    await writeTemp(ctx, `rate:${currency}`, String(rate), Date.now() + HOUR);
  },
});

export const spend = mutation({
  docs: "Засчитывает запрос к сервису курсов. false, если предел этого часа исчерпан",
  db: { read: ["_scheduled"], write: ["temp", "sweeps"] },
  scheduler: { bot: ["cleanup.sweep"] },
  args: {},
  handler: async (ctx): Promise<boolean> => countUp(ctx, "rates:requests", HOURLY_LIMIT, HOUR),
});
