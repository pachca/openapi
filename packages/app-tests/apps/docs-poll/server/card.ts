import { v, type WidgetBlock } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { when } from "../shared/dates";

/**
 * Опрос в сообщении чата. Функция выполняется для каждого, кто смотрит: чужой опрос ей не отдаст `polls.get`, а голос, итоги и
 * имена у каждого свои. Имена и аватары по `userId` подставит Пачка.
 */
export const poll = widget({
  docs: "Опрос в сообщении: варианты, ваш голос и итоги, если их уже можно видеть",
  size: "l",
  calls: ["polls.get", "polls.vote"],
  args: { id: v.id("polls") },
  handler: async (ctx, { id }) => {
    const data = await ctx.runQuery(api.polls.get, { id });
    const open = data.canVote && !data.closed && (data.revote || data.mine.length === 0);
    const status = data.closed ? "Опрос завершён" : data.closesAt ? `Открыт до ${when(data.closesAt)}` : "Открыт";
    const blocks: WidgetBlock[] = [
      { type: "heading", text: data.question, level: 3 },
      {
        type: "poll",
        ariaLabel: data.question,
        options: data.options.map((option, i) => ({
          value: option.id,
          label: option.label || `Вариант ${i + 1}`, // у варианта с одной картинкой подписи нет
          votes: option.votes,
          voters: option.voters?.map((person) => person.id),
          correct: option.correct,
        })),
        ...(data.multiple ? { multiple: true, value: data.mine } : { value: data.mine[0] }),
        total: data.voters,
        results: data.showResults,
        ...(open ? { action: { fn: api.polls.vote, args: { id } } } : {}),
      },
      { type: "text", text: `${status}, ответили ${data.voters} из ${data.audience}`, tone: "muted", size: "sm" },
    ];
    return { blocks, path: `/polls/${id}` };
  },
});
