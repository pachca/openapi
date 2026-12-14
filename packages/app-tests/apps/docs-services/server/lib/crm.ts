import { AppError, connection } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** CRM: ключ CRM_KEY платформа добавит в каждый запрос заголовком `Authorization: Bearer <ключ>`. */
export const crmApi = connection({ host: "crm.example.com", secret: "CRM_KEY", header: "Authorization", prefix: "Bearer " });

/** Запрос к CRM: любой отказ становится понятным текстом для человека. */
export async function crm(
  ctx: Ctx<{ fetch: [typeof crmApi] }>,
  path: `/${string}`,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<unknown> {
  const res = await ctx
    .fetch(`https://crm.example.com${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
    .catch(() => null); // не дошли: причина останется в журнале
  if (!res) throw new AppError("CRM не отвечает, попробуйте позже", { code: "crm_unavailable" });
  if (res.status === 404) throw new AppError("В CRM такой записи нет", { code: "not_found", status: 404 });
  if (!res.ok) throw new AppError(`CRM ответила отказом (${res.status})`, { code: "crm_refused" });
  return res.json().catch(() => {
    throw new AppError("CRM прислала непонятный ответ", { code: "crm_bad_reply" });
  });
}
