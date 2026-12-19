import { definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "./shared/board";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Лев Ковалёв"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
]);

/** Фото есть не у всех: у остальных на его месте инициалы. */
const photos: Record<string, string> = { "3": file("ия.png").url, "4": file("анна.png").url };

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
const ago = (hours: number) => Date.now() - hours * 3_600_000;

let next = 9;
/** Все три колонки, длинное название, сумма в миллион и в сто рублей. Заявка Льва Ковалёва в «Новых»: её он может убрать сам. */
const requests: { _id: number; _creationTime: number; title: string; sum: number; category: string; comment?: string; status: string; chat?: number; author: string }[] = [
  { _id: 8, _creationTime: ago(1), title: "Ноутбук для дизайнера", sum: 189_990, category: "hardware", comment: "Договорились о рассрочке на три месяца, ждём счёт от поставщика", status: "new", chat: 1, author: "3" },
  {
    _id: 7,
    _creationTime: ago(5),
    title: "Годовая подписка на сервис видеозвонков для всего отдела продаж с записью встреч и расшифровкой",
    sum: 1_250_000,
    category: "software",
    status: "new",
    chat: 2, author: "2",
  },
  { _id: 6, _creationTime: ago(26), title: "Батарейки для мышек", sum: 100, category: "office", status: "new", chat: 3, author: "4" },
  { _id: 5, _creationTime: ago(50), title: "Кресло в переговорную", sum: 34_500, category: "office", comment: "Старое сломалось, сидим на табуретке", status: "approval", chat: 4, author: "1" },
  { _id: 4, _creationTime: ago(75), title: "Монитор 27 дюймов", sum: 42_000, category: "hardware", status: "approval", chat: 5, author: "5" },
  { _id: 3, _creationTime: ago(170), title: "Кофе в офис на месяц", sum: 8_400, category: "office", status: "paid", chat: 6, author: "4" },
  { _id: 2, _creationTime: ago(220), title: "Лицензия редактора схем", sum: 15_600, category: "software", status: "paid", chat: 7, author: "2" },
  { _id: 1, _creationTime: ago(400), title: "Наушники для поддержки", sum: 27_300, category: "hardware", status: "paid", chat: 8, author: "3" },
];

const THINGS = ["Картриджи для принтера", "Стулья", "Кабели и переходники", "Флипчарт", "Вода и стаканы", "Лампы для столов", "Шредер", "Беспроводные мышки"];
/** Сорок заявок: длинные колонки и прокрутка доски. */
const many = Array.from({ length: 40 }, (_, i) => ({
  _id: 100 + i,
  _creationTime: ago(i * 3),
  title: `${THINGS[i % THINGS.length]}, ${(i % 4) + 2} этаж`,
  sum: 1_500 + i * 2_750,
  category: Object.keys(CATEGORIES)[i % 3]!,
  status: Object.keys(COLUMNS)[i % 3]!,
  author: String((i % 5) + 1),
  chat: 100 + i,
  authorName: people.get(String((i % 5) + 1)) ?? "Сотрудник",
  authorPhoto: photos[String((i % 5) + 1)],
}));

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor) }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    requests: {
      board: () => requests.map((r) => ({ ...r, authorName: people.get(r.author) ?? "Сотрудник", authorPhoto: photos[r.author] })),
      create: (args, { actor }) => {
        const title = args.title.trim();
        if (!title || title.length > 120) return fail("bad_title", "Название от 1 до 120 символов");
        if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) return fail("bad_sum", "Сумма в рублях, без копеек");
        if (!Object.hasOwn(CATEGORIES, args.category)) return fail("bad_category", "Выберите категорию");
        requests.unshift({ _id: next++, _creationTime: Date.now(), title, sum: args.sum, category: args.category, status: FIRST_COLUMN, chat: next, author: actor.id, comment: args.comment?.trim() || undefined });
      },
      update: ({ id, title, sum, category, comment }, { actor }) => {
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        const own = request.author === actor.id && request.status === FIRST_COLUMN;
        if (!own && !isAdmin(actor)) return fail("forbidden", "Заявку уже взяли в работу", 403);
        if (!title.trim() || title.trim().length > 120) return fail("bad_title", "Название от 1 до 120 символов");
        Object.assign(request, { title: title.trim(), sum, category, comment: comment?.trim() || undefined });
      },
      move: ({ id, status }, { actor }) => {
        if (!isAdmin(actor)) return fail("forbidden", "Карточки двигает администратор пространства", 403);
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        request.status = status;
      },
      remove: ({ id }, { actor }) => {
        const i = requests.findIndex((r) => r._id === id);
        if (i < 0) return;
        const own = requests[i]!.author === actor.id && requests[i]!.status === FIRST_COLUMN;
        if (!own && !isAdmin(actor)) return fail("forbidden", "Заявку уже взяли в работу", 403);
        requests.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/", name: "board" },
    { path: "/", name: "new", click: ["Заявка"] }, // окно «Новая заявка»
    { path: "/", name: "many", data: { requests: { board: many } } },
    { path: "/", name: "empty", data: { requests: { board: [] } } }, // «Заявок пока нет»
    { path: "/", name: "loading", data: { requests: { board: pending } } },
    { path: "/", name: "error", data: { requests: { board: fail("function_error", "Сбой в функции", 500) } } },
    { path: "/", name: "employee", actor: { id: "3", role: "user" } }, // карточки не двигаются, убрать можно только свою новую
  ],
});
