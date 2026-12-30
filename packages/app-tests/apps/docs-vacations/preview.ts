import { day, definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { vacationBlocks, VACATION_HEIGHT } from "./shared/card";
import { needsStatus } from "./shared/calendar";
import { daysIn, overlap } from "./shared/dates";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", { name: "Мария Белова", tags: ["Дизайн"] }],
  ["2", { name: "Константин Александрович Преображенский-Оболенский", tags: ["Разработка"] }],
  ["3", { name: "Лев Ковалёв", tags: ["Поддержка"] }],
  ["4", { name: "Анна Смирнова", tags: ["Разработка", "Дизайн"] }],
  ["5", { name: "Тимур Галиев", tags: ["Разработка"] }],
  ["6", { name: "Ольга Сергеева", tags: ["Поддержка"] }],
]);
const nameOf = (id: string) => people.get(id)?.name ?? "Сотрудник";
const photoOf = (id: string) => (["1", "3"].includes(id) ? file(`${id}.png`).url : undefined);

/** Отпуска согласует Анна Смирнова. */
const rules: { approver?: string } = { approver: "4" };

type Entry = { _id: number; _creationTime: number; owner: string; from: string; to: string; kind?: string; comment?: string; statusSet?: boolean; state?: string; approver?: string; reason?: string };

const bad = (from: string, to: string, kind: string, owner: string, except?: number) => {
  if (from > to) return fail("bad_period", "Проверьте даты");
  if (daysIn(from, to) > 60) return fail("long_period", "Дольше 60 дней не записать");
  if (vacations.some((x) => x._id !== except && x.owner === owner && x.state !== "rejected" && overlap(x, { from, to })))
    return fail("overlap", "На эти дни у вас уже есть запись", 409);
};

let next = 20;
/**
 * Вокруг сегодняшнего дня: двое, трое и четверо отсутствуют сразу, один день, переход в следующий месяц. Два отпуска ждут
 * решения Анны, один отклонён, свой отпуск Анна записала без согласования.
 */
const vacations: Entry[] = [
  { _id: 1, _creationTime: 0, owner: "1", from: day(-3), to: day(8), comment: "Буду в горах, отвечу после возвращения", statusSet: true, approver: "4" },
  { _id: 2, _creationTime: 0, owner: "2", from: day(-1), to: day(12), kind: "sick", comment: "Болею, отвечаю с задержкой" },
  { _id: 3, _creationTime: 0, owner: "3", from: day(2), to: day(2), kind: "dayoff", comment: "Переезжаю, буду вечером" },
  { _id: 4, _creationTime: 0, owner: "4", from: day(1), to: day(35), comment: "Дежурства передала Марии" },
  { _id: 5, _creationTime: 0, owner: "5", from: day(-5), to: day(-3), kind: "sick", comment: "Температура, не на связи" },
  { _id: 6, _creationTime: 0, owner: "6", from: day(-2), to: day(-2), kind: "dayoff", comment: "Личные дела" },
  { _id: 7, _creationTime: 0, owner: "6", from: day(3), to: day(5), comment: "Еду к родителям", state: "pending", approver: "4" },
  { _id: 12, _creationTime: 0, owner: "5", from: day(6), to: day(12), comment: "Свадьба брата в Казани", state: "pending", approver: "4" },
  { _id: 11, _creationTime: 0, owner: "1", from: day(10), to: day(10), kind: "dayoff", comment: "Сдаю на права" },
  { _id: 13, _creationTime: 0, owner: "1", from: day(40), to: day(50), state: "rejected", approver: "4", reason: "В эти дни выпуск новой версии, перенеси на неделю позже" },
  // Прошедшие: они видны в карточке сотрудника
  { _id: 8, _creationTime: 0, owner: "1", from: day(-90), to: day(-77), comment: "Море" },
  { _id: 9, _creationTime: 0, owner: "1", from: day(-40), to: day(-40), kind: "dayoff" },
];

const withNames = (x: Entry) => ({ ...x, ownerName: nameOf(x.owner), ownerPhoto: photoOf(x.owner), ownerTags: people.get(x.owner)?.tags ?? [] });

/** Как `vacations.get`: отклонённый видят автор, согласующий и администратор. */
const getFor = (id: number, actor: Actor) => {
  const x = vacations.find((y) => y._id === id);
  const admin = actor.role === "owner" || actor.role === "admin";
  if (!x || (x.state === "rejected" && actor.id !== x.owner && actor.id !== x.approver && !admin)) return null;
  return { ...withNames(x), approverName: x.approver && nameOf(x.approver), approverPhoto: x.approver && photoOf(x.approver), canDecide: x.state === "pending" && x.approver === actor.id, canSetStatus: x.owner === actor.id && needsStatus(x) };
};

const approver = { actor: { id: "4", role: "user" } } as const;

export default definePreview(api, {
  actor: { id: "1", role: "admin", audiences: ["managers"] },
  data: {
    tags: {
      sync: () => {}, // в Пачке берёт теги из Пачки, здесь они уже в примерах
      list: () => [...new Set([...people.values()].flatMap((x) => x.tags))].sort((a, b) => a.localeCompare(b)),
    },
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь оно уже в примерах
    },
    settings: {
      get: (_args, { actor }) => ({ approver: rules.approver ? { id: rules.approver, name: nameOf(rules.approver), src: photoOf(rules.approver) } : null, canEdit: actor.audiences?.includes("managers") ?? false }),
      save: ({ approver }) => {
        Object.assign(rules, { approver: approver ?? undefined });
      },
    },
    team: {
      list: () => [...people].map(([id, { name }]) => ({ id, name, src: photoOf(id) })).sort((a, b) => a.name.localeCompare(b.name)),
      refresh: () => {}, // в Пачке сверяет список с сотрудниками пространства, здесь он уже в примерах
    },
    vacations: {
      inRange: (range) => vacations.filter((x) => x.state !== "rejected" && overlap(x, range)).map(withNames),
      ofPerson: ({ owner }, { actor }) => vacations.filter((x) => x.owner === owner && (x.state !== "rejected" || owner === actor.id)).sort((a, b) => a.from.localeCompare(b.from)),
      get: ({ id }, { actor }) => getFor(id, actor),
      add: ({ from, to, kind = "vacation", comment }, { actor }) => {
        const wrong = bad(from, to, kind, actor.id);
        if (wrong) return wrong;
        const asks = kind === "vacation" && rules.approver && rules.approver !== actor.id;
        vacations.push({ _id: next, _creationTime: Date.now(), owner: actor.id, from, to, kind, ...(comment && { comment }), ...(asks && { state: "pending", approver: rules.approver }) });
        return next++;
      },
      update: ({ id, from, to, kind = "vacation", comment }, { actor }) => {
        const found = vacations.find((x) => x._id === id && x.owner === actor.id);
        if (!found) return fail("not_found", "Запись не найдена", 404);
        const wrong = bad(from, to, kind, actor.id, id);
        if (wrong) return wrong;
        Object.assign(found, { from, to, kind, comment: comment || undefined, statusSet: undefined });
      },
      remove: ({ id }, { actor }) => {
        const i = vacations.findIndex((x) => x._id === id && x.owner === actor.id);
        if (i < 0) return fail("not_found", "Запись не найдена", 404);
        vacations.splice(i, 1);
      },
    },
    approval: {
      decide: ({ id, approve, reason }, { actor }) => {
        const found = vacations.find((x) => x._id === id && x.approver === actor.id);
        if (!found) return fail("not_found", "Отпуск не найден", 404);
        Object.assign(found, approve ? { state: undefined } : { state: "rejected", reason });
      },
    },
    statuses: {
      now: ({ id }, { actor }) => {
        const found = vacations.find((x) => x._id === id && x.owner === actor.id);
        if (!found) return fail("not_found", "Запись не найдена", 404);
        found.statusSet = true;
      },
    },
    card: {
      vacation: ({ id }, { actor }) => ({ blocks: vacationBlocks(getFor(id, actor)) }),
    },
  },
  shots: [
    { path: "/", name: "calendar" },
    { path: "/", name: "pending", click: ["Только на согласовании"] }, // только ждущие отпуска
    { path: "/", name: "new", click: ["Добавить"] }, // окно «Новое отсутствие»: кто согласует
    { path: "/vacations/11", name: "edit", click: ["Редактировать"] }, // кто ещё отсутствует в эти дни
    { path: "/vacations/12", name: "approve", ...approver }, // согласующий решает в приложении
    { path: "/vacations/12", name: "reject", click: ["Отклонить"], ...approver },
    { path: "/vacations/13", name: "rejected" }, // свой отклонённый отпуск с причиной
    { path: "/", name: "rules", click: ["Настройки"] }, // окно аудитории «Настройка согласования»
    { path: "/", name: "calendar-employee", actor: { id: "5", role: "user" } }, // сотрудник не из аудитории: кнопки «Настройки» нет
    { path: "/", name: "person", click: ["ОС Ольга Сергеева"] }, // карточка сотрудника, кнопка названа вместе с инициалами аватарки
    { path: "/", name: "empty", data: { vacations: { inRange: [] } } }, // «В эти дни все на месте»
    { path: "/", name: "loading", data: { vacations: { inRange: pending } } },
    { path: "/", name: "error", data: { vacations: { inRange: fail("rate_limited", "Слишком много запросов", 429) } } },
  ],
  widgets: [
    { fn: api.card.vacation, args: { id: 12 }, height: VACATION_HEIGHT, path: "/vacations/12", name: "vacation-approver", ...approver },
    { fn: api.card.vacation, args: { id: 7 }, height: VACATION_HEIGHT, path: "/vacations/7", name: "vacation-author", actor: { id: "6", role: "user" } },
    { fn: api.card.vacation, args: { id: 2 }, height: VACATION_HEIGHT, path: "/vacations/2", name: "vacation-status", actor: { id: "2", role: "user" } }, // отпуск уже идёт, а статус не стоит
  ],
});
