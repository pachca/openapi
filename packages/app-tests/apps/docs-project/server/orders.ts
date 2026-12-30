import { err, ok, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";
import { CRM_HOST } from "./lib/crm-host";
import { employee } from "./lib/employee";
import statuses from "./lib/statuses.json";

export const status = action({
  docs: "Статус заказа клиента по номеру из сервиса заказов",
  callers: { ui: true },
  fetch: ["api.example.com", "test.api.example.com"],
  args: { number: v.string() },
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!/^\d+$/.test(args.number)) return err({ code: "bad_number", message: "Номер заказа это цифры" });
    const resResult = await ctx.fetch(`https://${CRM_HOST}/orders/${args.number}`);
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (res.status === 404) return err({ code: "not_found", status: 404, message: "Заказ не найден" });
    if (!res.ok) return err({ code: "crm_unavailable", message: "Сервис заказов не ответил" });
    const order = (await res.json()) as { status: string };
    const names: Record<string, string> = statuses;
    return ok(names[order.status] ?? order.status);
  },
});
