import { definePreview, pending } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { cardHeight, sqlBlock } from "./shared/card";

const review = (id: number, pr: number, title: string, state: string, tokens: number, problem?: string) => ({
  _id: id, pr, title, sha: `${id}f3c9a7be21`, state, attempts: 1, tokens, problem, url: state === "done" ? `https://github.com/romashka/shop/pull/${pr}` : undefined,
});
const reviews = [
  review(5, 218, "Корзина: пересчёт скидки, когда сотрудник меняет количество товаров и способ доставки", "working", 8200),
  review(4, 217, "Опечатка в письме о заказе", "done", 5400),
  review(3, 216, "Оплата по счёту", "skipped", 21_300),
  review(2, 215, "Новый каталог", "failed", 150_800, "readFile: Error: GitHub ответил 401"),
  review(1, 214, "Письмо о доставке", "stopped", 3100),
];
let digest = { on: true, hour: 9, reason: undefined as string | undefined, nextRunAt: undefined };

const SQL = `SELECT date_trunc('week', created_at) AS week,
       count(*) AS orders,
       sum(total) AS revenue
FROM orders
WHERE created_at >= date '2026-12-01'
GROUP BY 1
ORDER BY 1`;
const ANSWER = "В декабре **1 284 заказа** на 9,6 млн рублей. Больше всего на второй неделе, 412.";
const QUESTION = "@Аналитик сколько заказов было в декабре по неделям и на какую сумму?";
const title = { type: "text", strong: true, text: QUESTION, lines: 2 } as const;
const note = (text: string) => ({ type: "text", tone: "muted", text, lines: 2 }) as const;
const button = (text: string, fn: string, variant: "primary" | "secondary" = "secondary") => ({ type: "button", text, variant, action: { fn, args: { id: 1 } } }) as const;

const actor = { id: "1", role: "user" as const, audiences: ["analysts"] };

export default definePreview(api, {
  data: {
    digest: {
      mine: () => digest,
      turnOn: ({ hour }) => void (digest = { ...digest, on: true, hour, reason: undefined }),
      turnOff: () => void (digest = { ...digest, on: false }),
    },
    reviews: { list: () => reviews, stop: ({ id }) => void (reviews.find((row) => row._id === id)!.state = "stopped") },
    chat: {
      run: () => {},
      decline: () => {},
      stop: () => {},
      share: () => {},
      card: { blocks: [title, sqlBlock(SQL), { type: "row", blocks: [button("Выполнить", "chat.run", "primary"), button("Отказаться", "chat.decline")] }] },
    },
  },
  shots: [
    { path: "/", name: "problem", click: ["Ошибка"] },
    { path: "/", name: "home" },
    { path: "/", name: "off", data: { digest: { mine: { on: false, hour: 9, reason: "disabled", nextRunAt: undefined } }, reviews: { list: [] } } },
    { path: "/", name: "loading", data: { digest: { mine: pending }, reviews: { list: pending } } },
  ],
  widgets: [
    { fn: api.chat.card, args: { id: 1 }, name: "draft", actor, height: cardHeight({ sql: SQL }) },
    { fn: api.chat.card, args: { id: 1 }, name: "answer", actor, height: cardHeight({ sql: SQL, answer: ANSWER }), data: { chat: { card: { blocks: [title, { type: "markdown", text: ANSWER, lines: 20 }, sqlBlock(SQL), button("Показать всем", "chat.share")] } } } },
    { fn: api.chat.card, args: { id: 1 }, name: "working", actor, height: cardHeight({}), data: { chat: { card: { blocks: [title, note("Готовлю запрос"), button("Остановить", "chat.stop")] } } } },
    { fn: api.chat.card, args: { id: 1 }, name: "foreign", actor, height: cardHeight({}), data: { chat: { card: { blocks: [title, note("Ответ видит тот, кто спросил")] } } } },
  ],
});
