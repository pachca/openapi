import { day, definePreview, fail, pending } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { daysIn, monthsIn, overlap } from "./shared/dates";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Ия Ли"],
  ["4", "Анна Смирнова"],
]);

let next = 5;
/** Вокруг сегодняшнего дня: двое, трое и четверо в отпуске сразу (жёлтая плашка), один день, переход в следующий месяц. */
const vacations = [
  { _id: 1, _creationTime: 0, owner: "1", from: day(-3), to: day(8) },
  { _id: 2, _creationTime: 0, owner: "2", from: day(-1), to: day(12) },
  { _id: 3, _creationTime: 0, owner: "3", from: day(2), to: day(2) },
  { _id: 4, _creationTime: 0, owner: "4", from: day(1), to: day(35) },
];

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    vacations: {
      inMonth: ({ month }) =>
        vacations
          .filter((x) => monthsIn(x.from, x.to).includes(month))
          .map((x) => ({ ...x, ownerName: people.get(x.owner) ?? "Сотрудник" })),
      add: ({ from, to }, { actor }) => {
        if (from > to) return fail("bad_period", "Проверьте даты");
        if (daysIn(from, to) > 60) return fail("long_period", "Отпуск длиннее 60 дней не записать");
        if (vacations.some((x) => x.owner === actor.id && overlap(x, { from, to })))
          return fail("overlap", "На эти дни у вас уже есть отпуск", 409);
        vacations.push({ _id: next, _creationTime: Date.now(), owner: actor.id, from, to });
        return next++;
      },
      remove: ({ id }, { actor }) => {
        const i = vacations.findIndex((x) => x._id === id && x.owner === actor.id);
        if (i < 0) return fail("not_found", "Отпуск не найден", 404);
        vacations.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/", name: "calendar" },
    { path: "/", name: "new", click: ["Отпуск"] }, // окно «Новый отпуск»
    { path: "/", name: "empty", data: { vacations: { inMonth: [] } } }, // «В этом месяце отпусков нет»
    { path: "/", name: "loading", data: { vacations: { inMonth: pending } } },
    { path: "/", name: "error", data: { vacations: { inMonth: fail("rate_limited", "Слишком много запросов", 429) } } },
  ],
});
