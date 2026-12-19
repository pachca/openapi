import { day, definePreview, fail, file, pending } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { daysIn, overlap } from "./shared/dates";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", { name: "Мария Белова", tags: ["Дизайн"] }],
  ["2", { name: "Константин Александрович Преображенский-Оболенский", tags: ["Разработка"] }],
  ["3", { name: "Лев Ковалёв", tags: ["Поддержка"] }],
  ["4", { name: "Анна Смирнова", tags: ["Разработка", "Дизайн"] }],
  ["5", { name: "Тимур Ахметов", tags: ["Разработка"] }],
  ["6", { name: "Ольга Сергеева", tags: ["Поддержка"] }],
]);

const bad = (from: string, to: string, owner: string, except?: number) => {
  if (from > to) return fail("bad_period", "Проверьте даты");
  if (daysIn(from, to) > 60) return fail("long_period", "Дольше 60 дней не записать");
  if (vacations.some((x) => x._id !== except && x.owner === owner && overlap(x, { from, to })))
    return fail("overlap", "На эти дни у вас уже есть запись", 409);
};

let next = 10;
/** Вокруг сегодняшнего дня: двое, трое и четверо отсутствуют сразу, один день, переход в следующий месяц. */
const vacations: { _id: number; _creationTime: number; owner: string; from: string; to: string; kind?: string; comment?: string; statusSet?: boolean }[] = [
  { _id: 1, _creationTime: 0, owner: "1", from: day(-3), to: day(8), comment: "Буду в горах, отвечу после возвращения", statusSet: true },
  { _id: 2, _creationTime: 0, owner: "2", from: day(-1), to: day(12), kind: "sick", comment: "Болею, отвечаю с задержкой" },
  { _id: 3, _creationTime: 0, owner: "3", from: day(2), to: day(2), kind: "dayoff", comment: "Переезжаю, буду вечером" },
  { _id: 4, _creationTime: 0, owner: "4", from: day(1), to: day(35), comment: "Дежурства передала Марии" },
  { _id: 5, _creationTime: 0, owner: "5", from: day(-5), to: day(-3), kind: "sick", comment: "Температура, не на связи" },
  { _id: 6, _creationTime: 0, owner: "6", from: day(-2), to: day(-2), kind: "dayoff", comment: "Личные дела" },
  { _id: 7, _creationTime: 0, owner: "6", from: day(3), to: day(5), comment: "Еду к родителям" },
  // Прошедшие: они видны в карточке сотрудника
  { _id: 8, _creationTime: 0, owner: "1", from: day(-90), to: day(-77), comment: "Море" },
  { _id: 9, _creationTime: 0, owner: "1", from: day(-40), to: day(-40), kind: "dayoff" },
];

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    tags: {
      sync: () => {}, // в Пачке берёт теги из Пачки, здесь они уже в примерах
      list: () => [...new Set([...people.values()].flatMap((x) => x.tags))].sort((a, b) => a.localeCompare(b)),
    },
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь оно уже в примерах
    },
    vacations: {
      inRange: (range) =>
        vacations
          .filter((x) => overlap(x, range))
          .map((x) => ({ ...x, ownerName: people.get(x.owner)?.name ?? "Сотрудник", ownerPhoto: ["1", "3"].includes(x.owner) ? file(`${x.owner}.png`).url : undefined, ownerTags: people.get(x.owner)?.tags ?? [] })),
      ofPerson: ({ owner }) => vacations.filter((x) => x.owner === owner).sort((a, b) => a.from.localeCompare(b.from)),
      add: ({ from, to, kind, comment }, { actor }) => {
        const wrong = bad(from, to, actor.id);
        if (wrong) return wrong;
        vacations.push({ _id: next, _creationTime: Date.now(), owner: actor.id, from, to, kind, ...(comment && { comment }) });
        return next++;
      },
      update: ({ id, from, to, kind, comment }, { actor }) => {
        const found = vacations.find((x) => x._id === id && x.owner === actor.id);
        if (!found) return fail("not_found", "Запись не найдена", 404);
        const wrong = bad(from, to, actor.id, id);
        if (wrong) return wrong;
        Object.assign(found, { from, to, kind, comment: comment || undefined, statusSet: undefined });
      },
      remove: ({ id }, { actor }) => {
        const i = vacations.findIndex((x) => x._id === id && x.owner === actor.id);
        if (i < 0) return fail("not_found", "Запись не найдена", 404);
        vacations.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/", name: "calendar" },
    { path: "/", name: "new", click: ["Добавить"] }, // окно «Новое отсутствие»
    { path: "/", name: "person", click: ["ОС Ольга Сергеева"] }, // карточка сотрудника, кнопка названа вместе с инициалами аватарки
    { path: "/", name: "empty", data: { vacations: { inRange: [] } } }, // «В эти дни все на месте»
    { path: "/", name: "loading", data: { vacations: { inRange: pending } } },
    { path: "/", name: "error", data: { vacations: { inRange: fail("rate_limited", "Слишком много запросов", 429) } } },
  ],
});
