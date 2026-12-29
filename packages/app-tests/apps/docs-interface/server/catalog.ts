import { err, ok, v } from "@pachca/app-sdk/server";
import { action, job } from "../_generated/server";

export const search = action({
  docs: "Ищет товары в каталоге поставщика, до 20 штук",
  callers: { ui: true },
  fetch: ["api.example.com"],
  args: { text: v.string() },
  returns: v.array(v.object({ id: v.string(), name: v.string() })),
  handler: async (ctx, { text }) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const resResult = await ctx.fetch(`https://api.example.com/items?query=${encodeURIComponent(text)}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "catalog_unavailable", message: "Каталог не ответил, попробуйте ещё раз" });
    const items = (await res.json()) as { id: string; name: string }[];
    return ok(items.slice(0, 20).map(({ id, name }) => ({ id, name })));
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
    const resResult = await ctx.fetch("https://api.example.com/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "question_rejected", message: "Поставщик не принял вопрос" });
    return ok({ number: ((await res.json()) as { number: string }).number });
  },
});

export const order = job({
  docs: "Отправляет заказ поставщику",
  type: "action",
  fetch: ["api.example.com"],
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    const resResult = await ctx.fetch("https://api.example.com/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "order_rejected", message: "Поставщик не принял заказ" });
    return ok();
  },
});
