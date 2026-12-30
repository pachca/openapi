import { err, http, ok, v } from "@pachca/app-sdk/server";
import { job } from "../_generated/server";

const items = v.array(v.object({ sku: v.string(), count: v.number() }));
const failures = v.array(v.object({ sku: v.string(), code: v.string() }));
const batch = { remaining: v.array(v.string()), items, failures };

export const checkStock = job({
  docs: "Проверяет остатки по артикулам и показывает, какие проверить не удалось",
  callers: { ui: true },
  type: "action",
  args: { skus: v.array(v.string()) },
  returns: v.object({ items, failures }),
  handler: (ctx, { skus }) => {
    if (!skus.length || skus.length > 10 || skus.some((s) => !/^[A-Z0-9-]{1,32}$/.test(s))) {
      return err({ code: "bad_skus", message: "Укажите от 1 до 10 артикулов из заглавных латинских букв, цифр и дефиса" });
    }
    return ctx.job.next("request", { remaining: [...new Set(skus)], items: [], failures: [] });
  },
  steps: {
    request: {
      docs: "Запрашивает остаток одного товара у поставщика",
      type: "action",
      fetch: ["stock.example.com"],
      args: batch,
      handler: (ctx, { remaining, items, failures }) => {
        const [sku, ...rest] = remaining;
        if (!sku) return ok({ items, failures });
        return ctx.job.next("collect", {
          sku, remaining: rest, items, failures,
          reply: ctx.job.call(http.fetch, { url: `https://stock.example.com/items/${sku}`, timeout: 15_000 }),
        });
      },
    },
    collect: {
      docs: "Добавляет остаток или причину ошибки к результатам проверки",
      type: "action",
      args: { ...batch, sku: v.string(), reply: v.result(v.fetchResponse()) },
      handler: async (ctx, { remaining, items, failures, sku, reply }) => {
        if (reply.isErr()) {
          failures.push({ sku, code: reply.error.code });
        } else if (!reply.value.ok) {
          failures.push({ sku, code: `http_${reply.value.status}` });
        } else {
          const count: unknown = await reply.value.json().catch(() => null);
          if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0) {
            items.push({ sku, count });
          } else {
            failures.push({ sku, code: "invalid_count" });
          }
        }
        return ctx.job.next("request", { remaining, items, failures });
      },
    },
  },
});
