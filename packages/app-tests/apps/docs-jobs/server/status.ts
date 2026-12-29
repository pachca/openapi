import { err, type Result, type AppFailure, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation } from "../_generated/server";

export const plan = mutation({
  docs: "Ставит сотруднику статус «В отъезде» в выбранное им время",
  callers: { ui: true },
  schedules: { user: [internal.status.put] },
  args: { at: v.number() },
  handler: (ctx, args) => {
    if (args.at <= Date.now()) return err({ code: "past", message: "Это время уже прошло" });
    return ctx.schedules.create({
      name: "Статус «В отъезде»",
      as: "user", // задание сработает от имени того, кто нажал кнопку
      handler: internal.status.put,
      args: {},
      at: args.at,
    });
  },
});

export const put = job({
  docs: "Ставит статус «В отъезде» сотруднику, который его запланировал",
  type: "action",
  pachca: { user: ["profile_status:write"] },
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const updateStatusResult = await ctx.pachca.user.profile.updateStatus({ body: { status: { emoji: "✈️", title: "В отъезде" } } });
    if (updateStatusResult.isErr()) return err(updateStatusResult.error);
    return ok();
  },
});
