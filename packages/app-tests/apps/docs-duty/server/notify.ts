import { PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, type Ctx } from "../_generated/server";

type Bot = Ctx<{ pachca: { bot: ["messages:create"] } }>;
type Call = { _id: Id<"calls">; teamName: string; byName: string; dutyName: string; reason: string; duty: string; backup?: string; takenBy?: string };

/** Текст вызова: команда, кто зовёт и зачем. Тот же текст бот оставляет в сообщении, когда убирает кнопку. */
export function pageText(call: Call, backup: boolean): string {
  const reason = call.reason.split("\n").map((line) => `> ${line}`).join("\n");
  if (!backup) return `**Вызов дежурного, команда «${call.teamName}»**\nЗовёт ${call.byName}\n${reason}`;
  return `**Вызов резервного, команда «${call.teamName}»**\n${call.dutyName} молчит 15 минут. Зовёт ${call.byName}\n${reason}`;
}

/** Личное сообщение дежурному или резервному с кнопкой «Беру»: нажатие придёт событием в `bot.ts`. */
export async function sendPage(ctx: Bot, call: Call, backup: boolean): Promise<void> {
  const to = backup ? call.backup : call.duty;
  if (!to || call.takenBy) return;
  await ctx.pachca.bot.messages.createMessage({
    body: {
      message: {
        entityType: "user",
        entityId: Number(to),
        content: pageText(call, backup),
        buttons: [[{ text: "Беру", data: `take:${call._id}` }], [{ text: "Открыть график", url: ctx.app.url }]],
      },
    },
  });
}

/** Короткое сообщение сотруднику: чем кончился его вызов или просьба о замене. */
export async function sendNote(ctx: Bot, userId: string, content: string): Promise<void> {
  try {
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Открыть график", url: ctx.app.url }]] } } });
  } catch (e) {
    if (!(e instanceof PachcaError) || e.status !== 404) throw e; // сотрудника удалили: писать некому
  }
}

export const page = job({
  docs: "Пишет дежурному о вызове с кнопкой «Беру»",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.calls.byId],
  args: { id: v.id("calls") },
  handler: async (ctx, { id }): Promise<void> => {
    const call = await ctx.runQuery(internal.calls.byId, { id });
    if (call) await sendPage(ctx, call, false);
  },
});

export const tell = job({
  docs: "Пишет сотруднику, чем кончился его вызов или просьба о замене",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { userId: v.string(), content: v.string() },
  handler: async (ctx, { userId, content }): Promise<void> => sendNote(ctx, userId, content),
});
