import { type Result, type AppFailure, err, ok, connection, doc, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, mutation, query } from "../_generated/server";
import schema from "../schema";

/** Сервис курсов: ключ RATES_KEY платформа допишет к адресу параметром `api_key`. */
const ratesApi = connection({ host: "api.example.com", secret: "RATES_KEY", query: "api_key" });

export const refresh = action({
  docs: "Получает курс валюты из внешнего сервиса и сохраняет его",
  callers: { ui: true },
  fetch: [ratesApi],
  calls: [internal.rates.save],
  args: { code: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (!/^[A-Z]{3}$/.test(args.code)) return err({ code: "bad_code", message: "Код валюты это три буквы: USD" });
    const resResult = await ctx.fetch(`https://api.example.com/rates?code=${encodeURIComponent(args.code)}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "rate_unavailable", message: "Курс не получен" });
    const { rate } = (await res.json()) as { rate: number };
    const runMutationResult = await ctx.runMutation(internal.rates.save, { code: args.code, rate });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const save = mutation({
  docs: "Сохраняет курс валюты",
  db: { write: ["rates"] },
  args: { code: v.string(), rate: v.number() },
  handler: async (ctx, args) => {
    const old = await ctx.db.query("rates").withIndex("by_code", (q) => q.eq("code", args.code)).first().unwrapOr(null);
    if (old) {
      const patchResult = await ctx.db.patch("rates", old._id, { rate: args.rate });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("rates", args);
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});

export const list = query({
  docs: "Сохранённые курсы валют",
  callers: { ui: true, api: true },
  db: { read: ["rates"] },
  args: {},
  returns: v.array(doc(schema, "rates")),
  handler: (ctx) => ctx.db.query("rates").take(100),
});
