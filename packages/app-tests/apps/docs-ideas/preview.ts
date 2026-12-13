import { definePreview, fail, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { MAX_LENGTH } from "./shared/board";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Ия Ли"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
]);

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
const ago = (hours: number) => Date.now() - hours * 3_600_000;

let next = 7;
/** Свежие сверху: идея почти в 140 знаков, идея в три слова, одна без голосов. Мария Белова (текущий сотрудник) голосовала за две. */
const ideas = [
  { _id: 6, _creationTime: ago(1), text: "Бесплатный пробный месяц", author: "3", voters: [] as string[] },
  {
    _id: 5,
    _creationTime: ago(3),
    text: "Записать короткие видео о каждой функции и показывать их внутри продукта в тот момент, когда сотрудник впервые открывает нужный раздел",
    author: "2",
    voters: ["1", "4", "5"],
  },
  { _id: 4, _creationTime: ago(20), text: "Вебинар для клиентов в день запуска", author: "1", voters: ["2", "3"] },
  { _id: 3, _creationTime: ago(30), text: "Письмо всем, кто был на прошлой конференции, с приглашением попробовать", author: "4", voters: ["3"] },
  { _id: 2, _creationTime: ago(50), text: "Скидка для команд до десяти сотрудников", author: "5", voters: ["1", "2", "3", "4", "5"] },
  { _id: 1, _creationTime: ago(70), text: "Страница со сравнением тарифов", author: "2", voters: ["4"] },
];

/** Тридцать идей: длинный список и прокрутка. */
const many = Array.from({ length: 30 }, (_, i) => ({
  _id: 100 + i,
  _creationTime: ago(i),
  text: ["Партнёрская программа", "Подкаст о том, как команды работают без созвонов", "Шаблоны для отделов продаж", "Конкурс историй клиентов"][i % 4]!,
  author: String((i % 5) + 1),
  // Отмеченная реакция всегда с голосом: среди них голос самого сотрудника
  votes: (i * 7) % 11 || (i % 3 === 0 ? 1 : 0),
  authorName: people.get(String((i % 5) + 1)) ?? "Сотрудник",
  voted: i % 3 === 0,
}));

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor) }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    ideas: {
      list: ({ byVotes }, { actor }) =>
        ideas
          .map(({ voters, ...idea }) => ({ ...idea, votes: voters.length, authorName: people.get(idea.author) ?? "Сотрудник", voted: voters.includes(actor.id) }))
          .sort((a, b) => (byVotes ? b.votes - a.votes : 0) || b._creationTime - a._creationTime),
      add: ({ text }, { actor }) => {
        const trimmed = text.trim();
        if (!trimmed || trimmed.length > MAX_LENGTH) return fail("bad_text", `Идея до ${MAX_LENGTH} символов`);
        ideas.unshift({ _id: next++, _creationTime: Date.now(), text: trimmed, author: actor.id, voters: [] });
      },
      vote: ({ id }, { actor }) => {
        const idea = ideas.find((x) => x._id === id);
        if (!idea) return fail("not_found", "Идею удалили", 404);
        idea.voters = idea.voters.includes(actor.id) ? idea.voters.filter((x) => x !== actor.id) : [...idea.voters, actor.id];
      },
      remove: ({ id }, { actor }) => {
        const i = ideas.findIndex((x) => x._id === id);
        if (i < 0) return;
        if (ideas[i]!.author !== actor.id && !isAdmin(actor)) return fail("forbidden", "Удалить можно только свою идею", 403);
        ideas.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/", name: "ideas" },
    { path: "/", name: "popular", click: ["Популярные"] },
    { path: "/", name: "new", click: ["Идея"] }, // окно «Новая идея»
    { path: "/", name: "many", data: { ideas: { list: many } } },
    { path: "/", name: "empty", data: { ideas: { list: [] } } }, // «Идей пока нет»
    { path: "/", name: "loading", data: { ideas: { list: pending } } },
    { path: "/", name: "error", data: { ideas: { list: fail("rate_limited", "Слишком много запросов", 429) } } },
    { path: "/", name: "employee", actor: { id: "4", role: "user" } }, // крестик только у своей идеи
  ],
});
