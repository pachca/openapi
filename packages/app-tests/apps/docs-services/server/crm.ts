import { AppError, v } from "@pachca/app-sdk/server";
import { action, job } from "../_generated/server";
import { crm, crmApi } from "./lib/crm";

export const search = action({
  docs: "Ищет контакты в CRM по тексту",
  callers: { ui: true },
  fetch: [crmApi],
  args: { text: v.string() },
  returns: v.array(v.object({ id: v.string(), name: v.string() })),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const found = (await crm(ctx, `/contacts?text=${encodeURIComponent(args.text)}`)) as { id: string; name: string }[];
    return found.map(({ id, name }) => ({ id, name }));
  },
});

export const addDeal = job({
  docs: "Создаёт сделку с контактом в CRM, повтор не создаёт вторую",
  type: "action",
  callers: { ui: true },
  fetch: [crmApi],
  args: { contact: v.string(), title: v.string() },
  returns: v.object({ id: v.string() }),
  handler: async (ctx, args) => {
    // по этому ключу CRM узнаёт повтор и не создаёт сделку дважды,
    // а название закодировано, потому что кириллица в заголовке недопустима
    const key = `${ctx.app.id}-deal-${args.contact}-${encodeURIComponent(args.title)}`;
    const { id } = (await crm(ctx, "/deals", args, { "Idempotency-Key": key })) as { id: string };
    return { id };
  },
});
