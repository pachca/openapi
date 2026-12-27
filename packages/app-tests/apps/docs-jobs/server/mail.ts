import { AppError, v } from "@pachca/app-sdk/server";
import { job } from "../_generated/server";
import { exampleApi } from "./lib/api";

export const send = job({
  docs: "Отправляет письмо через почтовый сервис и возвращает номер письма",
  type: "action",
  callers: { ui: true },
  fetch: [exampleApi],
  args: { to: v.string(), text: v.string() },
  returns: v.object({ id: v.string() }),
  handler: async (ctx, args) => {
    const res = await ctx.fetch("https://api.example.com/letters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new AppError("Почта не приняла письмо, проверьте адрес", { code: "mail_rejected" });
    const { id } = (await res.json()) as { id: string };
    return { id };
  },
});
