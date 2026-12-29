import { type Result, type ResultAsync, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job } from "../_generated/server";
import { count, duration, FIRST_STAGE, STAGES } from "../shared/plans";

type Message = { to: string; content: string; button: { text: string; url: string } };

/** Каждое сообщение отдельно: если одному не дошло, второе всё равно уйдёт. Причина останется в журнале. */
async function sendAll<T>(send: (message: Message) => ResultAsync<T, AppFailure>, messages: Message[]) {
  let failed: AppFailure | undefined;
  for (const message of messages) {
    const sent = await send(message);
    if (sent.isErr()) failed = sent.error;
  }
  return failed ? err(failed) : ok();
}

/** В день выхода в 10:00: новичку приветствие со ссылкой на план, наставнику напоминание. */
export const welcome = job({
  docs: "Здоровается с новичком в день выхода и напоминает наставнику о нём",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.newcomers.forBot],
  args: { id: v.id("newcomers") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const newcomerResult = await ctx.runQuery(internal.newcomers.forBot, { id });
    if (newcomerResult.isErr()) return err(newcomerResult.error);
    const newcomer = newcomerResult.value;
    if (!newcomer || newcomer.welcome !== ctx.job.scheduleId) return ok(); // новичка убрали или перенесли день выхода
    const first = newcomer.tasks.filter((t) => t.stage === FIRST_STAGE);
    const minutes = first.reduce((sum, t) => sum + t.minutes, 0);
    return sendAll(
      ({ to, content, button }) =>
        ctx.pachca.bot.messages.createMessage({ body: { message: { entityType: "user", entityId: Number(to), content, buttons: [[button]] } } }),
      [
        {
          to: newcomer.userId,
          content: `Добро пожаловать в команду! ${STAGES[FIRST_STAGE]!.plan} уже готов: ${count(first.length, "шаг", "шага", "шагов")}, всего около ${duration(minutes)}. С любым вопросом пишите наставнику, это ${newcomer.mentorName}.`,
          button: { text: "Открыть план", url: `${ctx.app.url}/plan` },
        },
        {
          to: newcomer.mentor,
          content: `Сегодня выходит ${newcomer.name}, вы наставник. Загляните познакомиться и договоритесь о первой встрече.`,
          button: { text: "План новичка", url: `${ctx.app.url}/newcomers/${id}` },
        },
      ]
    );
  },
});

/** Новичок закрыл этап: наставнику пора обсудить, как прошло. */
export const finished = job({
  docs: "Пишет наставнику, что новичок прошёл все шаги этапа",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.newcomers.forBot],
  args: { id: v.id("newcomers"), stage: v.string(), steps: v.number() },
  handler: async (ctx, { id, stage, steps }): Promise<Result<null, AppFailure>> => {
    const newcomerResult = await ctx.runQuery(internal.newcomers.forBot, { id });
    if (newcomerResult.isErr()) return err(newcomerResult.error);
    const newcomer = newcomerResult.value;
    if (!newcomer) return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "user",
          entityId: Number(newcomer.mentor),
          content: `${newcomer.name} закрывает этап «${STAGES[stage]?.name ?? stage}»: отмечены все шаги, ${steps} из ${steps}. Самое время обсудить, как всё прошло.`,
          buttons: [[{ text: "План новичка", url: `${ctx.app.url}/newcomers/${id}` }]],
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
