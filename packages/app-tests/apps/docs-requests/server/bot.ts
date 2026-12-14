import { PachcaError, type Id } from "@pachca/app-sdk/server";
import type { OpenViewRequest } from "@pachca/app-sdk/pachca";
import { internal } from "../_generated/api";
import { pachcaEvent } from "../_generated/server";
import { LIMITS } from "../shared/requests";

const REFUSALS = {
  foreign: "Решение по этой заявке принимаете не вы",
  closed: "По этой заявке решения от вас не нужно",
};

const requestOf = (text: string | null | undefined): Id<"requests"> | undefined => {
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? (id as Id<"requests">) : undefined;
};

/** Причину отказа спрашивает форма Пачки: без причины автор не поймёт, что поправить. */
const refusalForm = (triggerId: string, request: Id<"requests">): OpenViewRequest => ({
  type: "modal",
  triggerId,
  callbackId: "reject",
  privateMetadata: String(request),
  view: {
    title: "Отклонить заявку",
    submitText: "Отклонить",
    blocks: [{ type: "input", name: "reason", label: "Причина", hint: "Её увидит автор заявки", multiline: true, required: true, maxLength: LIMITS.comment }],
  },
});

export const onClick = pachcaEvent("button.click", {
  docs: "Кнопки под сообщением о заявке: «Согласовать» записывает решение, «Отклонить» открывает форму с причиной",
  pachca: { bot: ["messages:create", "views:write"] },
  calls: ["approvals.decideByBot"],
  handler: async (ctx, event): Promise<void> => {
    const [action, number] = event.data.split(":");
    const request = requestOf(number);
    if (!request) return;
    const say = (content: string) => ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });

    if (action === "reject") {
      // Форму открываем первым делом: идентификатор нажатия живёт три секунды. Чья заявка и ждёт ли она, проверит отправка формы
      try {
        await ctx.pachca.bot.views.openView({ body: refusalForm(event.trigger_id, request) });
      } catch (e) {
        if (!(e instanceof PachcaError) || e.status !== 410) throw e;
        await say("Форма не успела открыться, нажмите кнопку ещё раз");
      }
      return;
    }

    if (action !== "approve") return;
    const outcome = await ctx.runMutation(internal.approvals.decideByBot, { request, userId: String(event.user_id), approve: true });
    if (outcome !== "done") await say(REFUSALS[outcome]); // при успехе сообщение правит internal.notify.close
  },
});

export const onSubmit = pachcaEvent("view.submit", {
  docs: "Форма с причиной отказа: отклоняет заявку от имени того, кто её заполнил",
  pachca: { bot: ["messages:create"] },
  calls: ["approvals.decideByBot"],
  handler: async (ctx, event): Promise<void> => {
    const request = requestOf(event.private_metadata);
    if (event.callback_id !== "reject" || !request) return;
    const reason = String(event.data.reason ?? "").trim();
    const outcome = reason
      ? await ctx.runMutation(internal.approvals.decideByBot, { request, userId: String(event.user_id), approve: false, comment: reason })
      : "empty";
    if (outcome === "done" || event.chat_id === null) return;
    const content = outcome === "empty" ? "Заявка не отклонена: напишите причину" : REFUSALS[outcome];
    await ctx.pachca.bot.messages.createMessage({ body: { message: { entityId: event.chat_id, content } } });
  },
});
