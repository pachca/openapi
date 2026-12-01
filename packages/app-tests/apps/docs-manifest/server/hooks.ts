import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { webhook } from "../_generated/server";

// Имя экспорта совпадает с ключом в manifest.webhooks, номер события лежит по пути data.event.id
export const orderChanged = webhook({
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
  body: v.object({ item: v.string(), left: v.number() }),
  handler: async (ctx, req): Promise<void> => {
    await ctx.runMutation(internal.stock.set, { item: req.body.item, left: req.body.left });
  },
});
