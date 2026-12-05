import { AppError, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";
import { CRM_HOST } from "./lib/crm-host";
import { employee } from "./lib/employee";
import statuses from "./lib/statuses.json";

export const status = action({
  docs: "Статус заказа клиента по номеру из сервиса заказов",
  callers: { iframe: true },
  fetch: ["api.example.com", "test.api.example.com"],
  args: { number: v.string() },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    if (!/^\d+$/.test(args.number)) throw new AppError("Номер заказа это цифры", { code: "bad_number" });
    const res = await ctx.fetch(`https://${CRM_HOST}/orders/${args.number}`);
    if (res.status === 404) throw new AppError("Заказ не найден", { code: "not_found", status: 404 });
    if (!res.ok) throw new AppError("Сервис заказов не ответил", { code: "crm_unavailable" });
    const order = (await res.json()) as { status: string };
    const names: Record<string, string> = statuses;
    return names[order.status] ?? order.status;
  },
});
