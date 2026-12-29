import { type Result, type AppFailure, err, ok } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { webhook } from "../_generated/server";

export const gitlab = webhook({
  docs: "Событие GitLab становится задачей",
  signature: { from: "gitlab", secret: "GITLAB_HOOK" },
  calls: [internal.tasks.addFromDeal],
  handler: async (ctx, req): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromDeal, { title: req.headers["x-gitlab-event"] ?? "GitLab", owner: "1" });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

// Постоянный секрет в заголовке, без подписи
export const shop = webhook({
  docs: "Заказ магазина становится задачей",
  signature: { from: "custom", secret: "SHOP_HOOK", header: "X-Shop-Token", value: "{secret}" },
  calls: [internal.tasks.addFromDeal],
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromDeal, { title: "Новый заказ", owner: "1" });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

// Время и подписи в одном заголовке через запятую, как у Stripe: t=1700000000,v1=5257a8…
export const payments = webhook({
  docs: "Оплата становится задачей",
  signature: {
    from: "custom",
    secret: "PAYMENTS_HOOK",
    header: "Stripe-Signature",
    value: "v1={hex}",
    signed: "{timestamp}.{body}",
    separator: ",",
    timestamp: { header: "Stripe-Signature", value: "t={timestamp}", tolerance: 300 },
  },
  id: { json: "id" },
  calls: [internal.tasks.addFromDeal],
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const runMutationResult = await ctx.runMutation(internal.tasks.addFromDeal, { title: "Пришла оплата", owner: "1" });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});
