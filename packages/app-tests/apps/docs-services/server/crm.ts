import { AppError, v } from "@pachca/app-sdk/server";
import { action, job } from "../_generated/server";
import { crm } from "./lib/crm";

export const search = action({
  args: { text: v.string() },
  returns: v.array(v.object({ id: v.string(), name: v.string() })),
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const found = (await crm(ctx, `/contacts?text=${encodeURIComponent(args.text)}`)) as { id: string; name: string }[];
    return found.map(({ id, name }) => ({ id, name }));
  },
});

export const addDeal = job({
  args: { contact: v.string(), title: v.string() },
  returns: v.object({ id: v.string() }),
  handler: async (ctx, args) => {
    const { id } = (await crm(ctx, "/deals", args)) as { id: string };
    return { id };
  },
});
