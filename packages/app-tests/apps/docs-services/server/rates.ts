import { AppError, connection, doc, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, query } from "../_generated/server";
import schema from "../schema";

/** Сервис курсов: ключ RATES_KEY платформа допишет к адресу параметром `api_key`. */
const ratesApi = connection({ host: "api.example.com", secret: "RATES_KEY", query: "api_key" });

export const refresh = action({
  docs: "Получает курс валюты из внешнего сервиса и сохраняет его",
  callers: { iframe: true },
  fetch: [ratesApi],
  calls: ["rates.save"],
  args: { code: v.string() },
  handler: async (ctx, args): Promise<void> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!/^[A-Z]{3}$/.test(args.code)) throw new AppError("Код валюты это три буквы: USD", { code: "bad_code" });
    const res = await ctx.fetch(`https://api.example.com/rates?code=${encodeURIComponent(args.code)}`);
    if (!res.ok) throw new AppError("Курс не получен", { code: "rate_unavailable" });
    const { rate } = (await res.json()) as { rate: number };
    await ctx.runMutation(internal.rates.save, { code: args.code, rate });
  },
});

export const save = internalMutation({
  docs: "Сохраняет курс валюты",
  db: { write: ["rates"] },
  args: { code: v.string(), rate: v.number() },
  handler: async (ctx, args) => {
    const old = await ctx.db.query("rates").withIndex("by_code", (q) => q.eq("code", args.code)).first();
    if (old) await ctx.db.patch("rates", old._id, { rate: args.rate });
    else await ctx.db.insert("rates", args);
  },
});

export const list = query({
  docs: "Сохранённые курсы валют",
  callers: { iframe: true, api: true },
  db: { read: ["rates"] },
  args: {},
  returns: v.array(doc(schema, "rates")),
  handler: (ctx) => ctx.db.query("rates").take(100),
});
