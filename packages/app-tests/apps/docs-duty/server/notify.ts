import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";

type Call = { teamName: string; byName: string; dutyName: string; reason: string };

/** Текст вызова: команда, кто зовёт и зачем. Тот же текст бот оставляет в сообщении, когда убирает кнопку. */
export function pageText(call: Call, backup: boolean): string {
  const reason = call.reason.split("\n").map((line) => `> ${line}`).join("\n");
  if (!backup) return `**Вызов дежурного, команда «${call.teamName}»**\nЗовёт ${call.byName}\n${reason}`;
  return `**Вызов резервного, команда «${call.teamName}»**\n${call.dutyName} молчит 15 минут. Зовёт ${call.byName}\n${reason}`;
}

/** Личное сообщение дежурному или резервному с кнопкой «Беру»: нажатие придёт событием в `bot.ts`. */
export const page = internalAction({
  docs: "Пишет дежурному или резервному о вызове с кнопкой «Беру»",
  pachca: { bot: ["messages:create"] },
  calls: ["calls.byId"],
  args: { id: v.id("calls"), backup: v.boolean() },
  handler: async (ctx, { id, backup }): Promise<void> => {
    const call = await ctx.runQuery(internal.calls.byId, { id });
    if (!call || call.takenBy) return;
    const to = backup ? call.backup : call.duty;
    if (!to) return;
    await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(to),
          content: pageText(call, backup),
          buttons: [[{ text: "Беру", data: `take:${id}` }], [{ text: "Открыть график", url: ctx.app.url }]],
        },
      },
    });
  },
});

/** Короткое сообщение сотруднику: чем кончился его вызов или просьба о замене. */
export const tell = internalAction({
  docs: "Пишет сотруднику, чем кончился его вызов или просьба о замене",
  pachca: { bot: ["messages:create"] },
  args: { userId: v.string(), content: v.string() },
  handler: async (ctx, { userId, content }): Promise<void> => {
    try {
      await ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Открыть график", url: ctx.app.url }]] } } });
    } catch (e) {
      if (!(e instanceof PachcaError) || e.status !== 404) throw e; // сотрудника удалили: писать некому
    }
  },
});
