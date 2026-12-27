import { AppError, v } from "@pachca/app-sdk/server";
import { action, job } from "../_generated/server";

export const search = action({
  docs: "Ищет товары в каталоге поставщика, до 20 штук",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.array(v.object({ id: v.string(), name: v.string() })),
  handler: async (ctx, { text }) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const res = await ctx.fetch(`https://api.example.com/items?query=${encodeURIComponent(text)}`);
    if (!res.ok) throw new AppError("Каталог не ответил, попробуйте ещё раз", { code: "catalog_unavailable" });
    const items = (await res.json()) as { id: string; name: string }[];
    return items.slice(0, 20).map(({ id, name }) => ({ id, name }));
  },
});

export const ask = job({
  docs: "Отправляет вопрос поставщику и возвращает номер обращения",
  type: "action",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.object({ number: v.string() }),
  handler: async (ctx, { text }) => {
    const res = await ctx.fetch("https://api.example.com/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new AppError("Поставщик не принял вопрос", { code: "question_rejected" });
    return { number: ((await res.json()) as { number: string }).number };
  },
});

export const order = job({
  docs: "Отправляет заказ поставщику",
  type: "action",
  fetch: ["api.example.com"],
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    const res = await ctx.fetch("https://api.example.com/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) throw new AppError("Поставщик не принял заказ", { code: "order_rejected" });
  },
});
