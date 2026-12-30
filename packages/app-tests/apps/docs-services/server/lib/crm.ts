import { type Result, type AppFailure, err, ok, connection } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** CRM: ключ CRM_KEY платформа добавит в каждый запрос заголовком `Authorization: Bearer <ключ>`. */
export const crmApi = connection({ host: "crm.example.com", secret: "CRM_KEY", header: "Authorization", prefix: "Bearer " });

/** Запрос к CRM: любой отказ становится понятным текстом для человека. */
export async function crm(
  ctx: Ctx<{ fetch: [typeof crmApi] }>,
  path: `/${string}`,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Result<unknown, AppFailure>> {
  const res = await ctx
    .fetch(`https://crm.example.com${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
    .unwrapOr(null); // не дошли: причина останется в журнале
  if (!res) return err({ code: "crm_unavailable", message: "CRM не отвечает, попробуйте позже" });
  if (res.status === 404) return err({ code: "not_found", status: 404, message: "В CRM такой записи нет" });
  if (!res.ok) return err({ code: "crm_refused", message: `CRM ответила отказом (${res.status})` });
  try {
    return ok(await res.json());
  } catch {
    return err({ code: "crm_bad_reply", message: "CRM прислала непонятный ответ" });
  }
}
