import { err, http, ok, v } from "@pachca/app-sdk/server";
import { action, job } from "../_generated/server";
import { crm, crmApi } from "./lib/crm";

export const search = action({
  docs: "Ищет контакты в CRM по тексту",
  callers: { ui: true },
  fetch: [crmApi],
  args: { text: v.string() },
  returns: v.array(v.object({ id: v.string(), name: v.string() })),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const crmResult = await crm(ctx, `/contacts?text=${encodeURIComponent(args.text)}`);
    if (crmResult.isErr()) return err(crmResult.error);
    const found = (crmResult.value) as { id: string; name: string }[];
    return ok(found.map(({ id, name }) => ({ id, name })));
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
    return ctx.job.next("receive", {
      reply: ctx.job.call(http.fetch, {
        url: "https://crm.example.com/deals",
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(args),
        timeout: 60_000,
      }),
    });
  },
  steps: {
    receive: {
      docs: "Проверяет ответ CRM и возвращает номер сделки",
      type: "action",
      args: { reply: v.result(v.fetchResponse()) },
      handler: async (_ctx, { reply }) => {
        if (reply.isErr()) return err(reply.error);
        if (!reply.value.ok) return err({ code: "crm_refused", message: "CRM отклонила сделку" });
        const { id } = (await reply.value.json()) as { id: string };
        return ok({ id });
      },
    },
  },
});
