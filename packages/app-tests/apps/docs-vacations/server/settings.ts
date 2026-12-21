import { AppError, audience, v } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Кто настраивает согласование: выбирает согласующего отпусков. Состав задаёт администратор пространства в настройках приложения. */
export const managers = audience({ name: "Настройка согласования", docs: "Выбирают, кто согласует отпуска сотрудников" });

/** Правила согласования. Пока администратор их не задал, отпуск записывается сразу. */
export async function rulesOf(ctx: Ctx<{ db: { read: ["settings"] } }>) {
  const row = await ctx.db.query("settings").first();
  return { approver: row?.approver };
}

export const get = query({
  docs: "Кто согласует отпуска: форма подсказывает по нему",
  callers: { ui: true },
  db: { read: ["settings", "people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const { approver } = await rulesOf(ctx);
    const member = approver && (await membersOf(ctx, [approver])).get(approver);
    // Кнопку «Настройки» экран показывает тем, кто в аудитории: остальным функция всё равно откажет
    const canEdit = ctx.actor?.audiences.includes("managers") ?? false;
    return { approver: approver && member ? { id: approver, name: member.name, src: member.src } : null, canEdit };
  },
});

/** Строка настроек одна на приложение: первая правка её создаёт, следующие меняют. Ждущие отпуска остаются у прежнего согласующего. */
export const save = mutation({
  docs: "Задаёт, кто согласует отпуска. Открыта аудитории «Настройка согласования»",
  callers: { ui: true },
  audiences: [managers],
  db: { read: ["people"], write: ["settings"] },
  args: { approver: v.union(v.string(), v.null()) },
  handler: async (ctx, { approver }): Promise<void> => {
    employee(ctx.actor); // остальное решает аудитория managers у функции
    if (approver && !(await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", approver)).first())) {
      throw new AppError("Такого сотрудника нет в пространстве", { code: "bad_approver" });
    }
    const row = await ctx.db.query("settings").first();
    if (row) await ctx.db.patch("settings", row._id, { approver });
    else await ctx.db.insert("settings", { ...(approver && { approver }) });
  },
});
