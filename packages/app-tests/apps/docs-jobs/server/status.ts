import { err, type Result, type AppFailure, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";

export const plan = mutation({
  docs: "Ставит сотруднику статус «В отъезде» в выбранное им время",
  callers: { ui: true },
  schedules: { user: [internal.status.put] },
  args: { at: v.number(), city: v.string() },
  handler: (ctx, args) => {
    if (args.at <= Date.now()) return err({ code: "past", message: "Это время уже прошло" });
    return ctx.schedules.create({
      name: "Статус «В отъезде»",
      as: "user", // задание сработает от имени того, кто нажал кнопку
      handler: internal.status.put,
      args: { city: args.city },
      at: args.at,
    });
  },
});

export const put = job({
  docs: "Ставит статус «В отъезде» сотруднику, который его запланировал",
  type: "action",
  pachca: { user: ["profile_status:write"] },
  args: { city: v.string() },
  handler: async (ctx, { city }): Promise<Result<null, AppFailure>> => {
    const updateStatusResult = await ctx.pachca.user.profile.updateStatus({ body: { status: { emoji: "✈️", title: `В отъезде, ${city}` } } });
    if (updateStatusResult.isErr()) return err(updateStatusResult.error);
    return ok();
  },
});

export const planned = query({
  docs: "Личные расписания сотрудника: что сработает и когда",
  callers: { ui: true },
  schedules: { list: true },
  args: {},
  handler: (ctx) => ctx.schedules.list().map((all) => all.map(({ id, name, state, nextAt }) => ({ id, name, state, nextAt }))),
});

export const city = query({
  docs: "В какой город запланирован отъезд, или null, если такого расписания у сотрудника нет",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: (ctx, { id }) => ctx.schedules.get(id, internal.status.put).map((schedule) => schedule && schedule.args.city), // тип string из args задания put
});
