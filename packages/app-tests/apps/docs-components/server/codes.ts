import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";
import { employee } from "./lib/access";

// Проверка кода из СМС для примера OtpInput. Настоящая сверяет код, который отправила, и считает попытки
export const check = mutation({
  docs: "Проверка кода из СМС для примера OtpInput",
  callers: { ui: true },
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (code !== "246810") return err({ code: "wrong_code", message: "Неверный код, проверьте СМС" });
    return ok();
  },
});
