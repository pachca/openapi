import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { webhook } from "../_generated/server";

// Подпись проверяет платформа, номер события лежит по пути data.event.id
export const orderChanged = webhook({
  docs: "Принимает смену статуса заказа от службы доставки",
  calls: [internal.orders.setStatus],
  signature: { from: "custom", secret: "ORDER_SIGNATURE", header: "X-Signature", value: "{hex}" },
  id: { json: "data.event.id" },
  body: v.object({
    data: v.object({
      event: v.object({ id: v.string() }),
      order: v.object({ number: v.string(), status: v.string() }),
    }),
  }),
  handler: async (ctx, req): Promise<void> => {
    const { number, status } = req.body.data.order;
    await ctx.runMutation(internal.orders.setStatus, { number, status });
  },
});

export const stockChanged = webhook({
  docs: "Принимает остатки со склада, только с его адресов",
  calls: [internal.stock.set],
  allow: ["203.0.113.10", "198.51.100.0/24"],
  body: v.object({ item: v.string(), left: v.number() }),
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.stock.set, { item: req.body.item, left: req.body.left });
  },
});
