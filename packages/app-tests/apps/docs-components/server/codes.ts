import { AppError, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";
import { employee } from "./lib/access";

// Проверка кода из СМС для примера OtpInput. Настоящая сверяет код, который отправила, и считает попытки
export const check = mutation({
  docs: "Проверка кода из СМС для примера OtpInput",
  callers: { ui: true },
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<void> => {
    employee(ctx.actor);
    if (code !== "246810") throw new AppError("Неверный код, проверьте СМС", { code: "wrong_code" });
  },
});
