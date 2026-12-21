import { day, definePreview, fail, pending } from "@pachca/app-sdk/preview";
import type { Id } from "@pachca/app-sdk";
import { api } from "./_generated/api";
import { addDays, daysIn, overlap, shiftMonth } from "./shared/dates";
import { clash, hoursPerDay, isTime, LONGEST, periodName } from "./shared/shifts";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map<string, { name: string; src?: string }>([
  ["2", { name: "Константин Александрович Преображенский-Оболенский" }],
  ["1", { name: "Мария Белова" }],
  ["3", { name: "Лев Ковалёв" }],
  ["4", { name: "Анна Смирнова" }],
  ["5", { name: "Тимур Галиев" }],
]);
const nameOf = (id: string) => people.get(id)?.name ?? "Сотрудник";

const teams = [
  { _id: 1 as Id<"teams">, name: "Поддержка" },
  { _id: 2 as Id<"teams">, name: "Инфраструктура" },
];
const members: { team: number; userId: string }[] = [
  ...["2", "1", "3", "4"].map((userId) => ({ team: 1, userId })),
  ...["5", "3"].map((userId) => ({ team: 2, userId })),
];

type Shift = { _id: number; team: number; userId: string; backup?: string; from: string; to: string; start?: string; end?: string };
let next = 20;
/**
 * Поддержка дежурит по часам, две смены в день: Анна с утра, Лев вечером. Константин ищет замену на дежурство, которое сам взял у
 * Марии. Инфраструктура дежурит на весь день.
 */
const shifts: Shift[] = [
  { _id: 1, team: 1, userId: "3", from: day(-9), to: day(-3), start: "08:00", end: "16:00" },
  { _id: 7, team: 1, userId: "1", from: day(-9), to: day(-3), start: "16:00", end: "00:00" },
  { _id: 2, team: 1, userId: "4", backup: "3", from: day(-2), to: day(4), start: "08:00", end: "16:00" },
  { _id: 8, team: 1, userId: "3", backup: "4", from: day(-2), to: day(4), start: "16:00", end: "00:00" },
  { _id: 3, team: 1, userId: "2", backup: "1", from: day(5), to: day(11), start: "08:00", end: "16:00" },
  { _id: 9, team: 1, userId: "4", from: day(5), to: day(11), start: "16:00", end: "00:00" },
  { _id: 4, team: 1, userId: "1", from: day(12), to: day(18), start: "08:00", end: "16:00" },
  { _id: 5, team: 2, userId: "5", backup: "3", from: day(-1), to: day(5) },
  { _id: 6, team: 2, userId: "3", from: day(6), to: day(12) },
];
const swaps = [
  { _id: 1, shift: 3, team: 1, from: "1", reason: "Переезд, договорились заранее.", state: "taken", takenBy: "2", closedAt: Date.now() - 6 * 86_400_000 },
  { _id: 2, shift: 3, team: 1, from: "2", reason: "Улетаю на конференцию в Казань, вернусь к концу месяца.", state: "open" },
];

const shown = (x: Shift) => {
  const swap = swaps.find((s) => s.shift === x._id && s.state === "open");
  return {
    _id: x._id as Id<"shifts">,
    team: x.team as Id<"teams">,
    teamName: teams.find((t) => t._id === x.team)!.name,
    userId: x.userId,
    name: nameOf(x.userId),
    photo: people.get(x.userId)?.src,
    backup: x.backup,
    backupName: x.backup && nameOf(x.backup),
    backupPhoto: x.backup && people.get(x.backup)?.src,
    from: x.from,
    to: x.to,
    start: x.start,
    end: x.end,
    swap: swap && { _id: swap._id as Id<"swaps">, reason: swap.reason },
  };
};

const bad = (team: number, userId: string, when: { from: string; to: string; start?: string; end?: string }, except?: number) => {
  if (when.from > when.to) return fail("bad_period", "Проверьте даты");
  if (daysIn(when.from, when.to) > LONGEST) return fail("long_period", "Дежурство не длиннее четырёх недель");
  if (when.start && (!isTime(when.start) || !isTime(when.end!) || hoursPerDay(when)! <= 0)) return fail("bad_hours", "Проверьте часы дежурства: начало раньше конца, «00:00» в конце это полночь");
  if (shifts.some((x) => x._id !== except && x.team === team && clash(x, when))) return fail("overlap", "В эти дни и часы в команде уже есть дежурный", 409);
  if (shifts.some((x) => x._id !== except && x.userId === userId && clash(x, when))) return fail("busy", "В эти дни и часы у него уже есть дежурство", 409);
};

/** Месяц через два от нынешнего, как его называет выбор месяца на экране «Часы»: «Февраль 2027». */
const later = (() => {
  const month = shiftMonth(day(0).slice(0, 7), 2);
  const names = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  return `${names[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
})();

/** Часы за месяц, как считает сервер: только дни этого месяца. */
function hoursOfMonth(team: number, month: string) {
  const period = { from: `${month}-01`, to: addDays(`${shiftMonth(month, 1)}-01`, -1) };
  const own = shifts.filter((x) => x.team === team && overlap(x, period));
  const days = (x: Shift) => daysIn(x.from < period.from ? period.from : x.from, x.to > period.to ? period.to : x.to);
  const ids = [...new Set([...members.filter((m) => m.team === team).map((m) => m.userId), ...own.map((x) => x.userId)])];
  return ids
    .map((userId) => {
      const mine = own.filter((x) => x.userId === userId);
      return {
        userId,
        name: nameOf(userId),
        photo: people.get(userId)?.src,
        shifts: mine.length,
        hours: mine.reduce((sum, x) => sum + (hoursPerDay(x) ?? 0) * days(x), 0),
        allDay: mine.filter((x) => hoursPerDay(x) === null).reduce((sum, x) => sum + days(x), 0),
      };
    })
    .sort((a, b) => b.hours - a.hours || b.allDay - a.allDay || a.name.localeCompare(b.name, "ru"));
}

/** Просьба Константина о замене, как её называют «Уведомления». */
const swapTitle = `${nameOf("2")} ищет замену: ${periodName(day(5), day(11))}`;

/** Вызов четыре минуты назад: дежурная ещё не ответила, через 11 минут вызов уйдёт резервному. */
const waiting = {
  _id: 1 as Id<"calls">,
  at: Date.now() - 4 * 60_000,
  reason: "Клиент «Северный ветер» не может оплатить заказ, на последнем шаге ошибка 502",
  state: "waiting",
  by: { name: nameOf("5") },
  duty: { name: nameOf("4") },
  backup: { name: nameOf("3"), src: people.get("3")?.src },
  takenBy: undefined,
  takenByBackup: false,
  takenAt: undefined,
  escalatedAt: undefined,
  escalatesAt: Date.now() + 11 * 60_000,
};

export default definePreview(api, {
  // Координатор графика: видит кнопки назначения и состава команды
  actor: { id: "1", role: "user", audiences: ["coordinators"] },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь оно уже в примерах
    },
    teams: {
      list: (_args, { actor }) => ({ teams, coordinator: actor.audiences.includes("coordinators") }),
      members: ({ team }) =>
        members
          .filter((x) => x.team === team)
          .map((x) => ({ id: x.userId, name: nameOf(x.userId), src: people.get(x.userId)?.src }))
          .sort((a, b) => a.name.localeCompare(b.name, "ru")),
      create: ({ name }) => {
        teams.push({ _id: next as Id<"teams">, name });
        return next++ as Id<"teams">;
      },
      rename: ({ id, name }) => {
        teams.find((x) => x._id === id)!.name = name;
      },
      colleagues: () => [...people].map(([id, x]) => ({ id, ...x })),
      addMember: ({ team, userId }) => {
        if (members.some((x) => x.team === team && x.userId === userId)) return fail("member", "Сотрудник уже в команде", 409);
        members.push({ team, userId });
      },
      remove: ({ id }) => {
        if (shifts.some((x) => x.team === id && x.to >= day(0))) return fail("has_shifts", "У команды есть дежурства впереди. Уберите их из графика, потом удалите команду", 409);
        teams.splice(teams.findIndex((x) => x._id === id), 1);
      },
      removeMember: ({ team, userId }) => {
        if (shifts.some((x) => x.team === team && x.userId === userId && x.to >= day(0))) {
          return fail("has_shifts", "У сотрудника есть дежурства впереди. Передайте их другому, потом уберите его из команды", 409);
        }
        members.splice(members.findIndex((x) => x.team === team && x.userId === userId), 1);
      },
    },
    shifts: {
      inRange: ({ team, from, to }) => shifts.filter((x) => x.team === team && overlap(x, { from, to })).map(shown),
      get: ({ id }) => {
        const found = shifts.find((x) => x._id === id);
        return found ? shown(found) : null;
      },
      // На снимках всегда день: сейчас дежурит утренняя смена, а не та, что выпала на час съёмки
      now: ({ team }) => {
        const found = shifts.find((x) => x.team === team && overlap(x, { from: day(0), to: day(0) }) && (!x.start || x.start === "08:00"));
        return found ? shown(found) : null;
      },
      hoursOfMonth: ({ team, month }) => hoursOfMonth(team, month),
      history: ({ shift }) =>
        swaps
          .filter((x) => x.shift === shift && x.state === "taken")
          .map((x) => ({ _id: x._id as Id<"swaps">, from: nameOf(x.from), fromPhoto: people.get(x.from)?.src, to: nameOf(x.takenBy!), photo: people.get(x.takenBy!)?.src, reason: x.reason, at: x.closedAt! })),
      add: ({ team, userId, backup, from, to, start, end }) => {
        const wrong = bad(team, userId, { from, to, start, end });
        if (wrong) return wrong;
        shifts.push({ _id: next, team, userId, backup: backup || undefined, from, to, start, end });
        return next++ as Id<"shifts">;
      },
      update: ({ id, userId, backup, from, to, start, end }) => {
        const found = shifts.find((x) => x._id === id)!;
        const wrong = bad(found.team, userId, { from, to, start, end }, id);
        if (wrong) return wrong;
        Object.assign(found, { userId, backup: backup || undefined, from, to, start, end });
      },
      remove: ({ id }) => {
        shifts.splice(shifts.findIndex((x) => x._id === id), 1);
      },
    },
    swaps: {
      open: ({ team }) =>
        swaps
          .filter((x) => x.team === team && x.state === "open")
          .map((x) => {
            const shift = shifts.find((s) => s._id === x.shift)!;
            return { _id: x._id as Id<"swaps">, shift: shift._id as Id<"shifts">, from: shift.from, to: shift.to, userId: x.from, name: nameOf(x.from), reason: x.reason };
          }),
      ask: ({ shift, reason }, { actor }) => {
        swaps.push({ _id: next++, shift, team: shifts.find((x) => x._id === shift)!.team, from: actor.id, reason: reason || "", state: "open" });
      },
      cancel: ({ id }) => {
        swaps.find((x) => x._id === id)!.state = "canceled";
      },
      take: ({ id }, { actor }) => {
        const swap = swaps.find((x) => x._id === id)!;
        const shift = shifts.find((x) => x._id === swap.shift)!;
        const mine = shifts.find((x) => x.userId === actor.id && clash(x, shift));
        if (mine) return fail("busy", "В эти дни у вас своё дежурство", 409);
        Object.assign(swap, { state: "taken", takenBy: actor.id, closedAt: Date.now() });
        shift.userId = actor.id;
      },
    },
    calls: {
      latest: ({ team }) => (team === 1 ? waiting : null),
      call: () => 2 as Id<"calls">,
    },
  },
  shots: [
    { path: "/", name: "calendar" },
    { path: "/", name: "month", click: ["2 недели", "Месяц"] },
    { path: "/", name: "notifications", click: ["Уведомления"] }, // вызов без ответа и просьба о замене
    { path: "/", name: "shift", click: ["Уведомления", swapTitle] }, // панель дежурства глазами координатора: правка в меню
    { path: "/", name: "call", data: { calls: { latest: null } }, click: ["Позвать дежурного"] }, // форма вызова, пока прежнего нет
    { path: "/", name: "call-progress", click: ["Уведомления", `Вызов ждёт ответа: ${nameOf("4")}`] }, // ход вызова по шагам
    { path: "/", name: "new-shift", click: ["Дежурство"] },
    { path: "/", name: "new-shift-hours", click: ["Дежурство", "Весь день"] }, // дежурство на весь день: часов нет
    { path: "/settings", name: "settings" }, // настройки: команды строками с составом
    { path: "/settings", name: "settings-menu", click: ["Действия с командой «Поддержка»"] }, // правка и удаление
    { path: "/settings", name: "settings-edit", click: ["Действия с командой «Поддержка»", "Редактировать"] }, // название и состав одним окном
    { path: "/settings", name: "settings-new", click: ["Новая команда"] },
    { path: "/settings", name: "settings-delete", click: ["Действия с командой «Поддержка»", "Удалить"] }, // вопрос перед удалением
    { path: "/settings", name: "settings-employee", actor: { id: "3", role: "user" } }, // не координатор: экран закрыт
    { path: "/hours", name: "hours" }, // часы за месяц: смены Поддержки по 8 часов
    { path: "/hours", name: "hours-infra", click: ["Команда", "Инфраструктура"] }, // дежурства на весь день: дни, а не часы
    { path: "/hours", name: "hours-next", click: ["Месяц", later] }, // через два месяца ещё ничего не назначено
    // Сотрудник без прав координатора: видит просьбу о замене и берёт дежурство
    { path: "/", name: "employee", actor: { id: "3", role: "user" } },
    { path: "/", name: "swap", actor: { id: "3", role: "user" }, click: ["Уведомления", swapTitle] },
    // Вызов взял резервный: дежурная не ответила за 15 минут
    {
      path: "/",
      name: "call-taken",
      data: {
        calls: { latest: { ...waiting, at: Date.now() - 25 * 60_000, state: "taken", takenBy: nameOf("3"), takenByBackup: true, escalatedAt: Date.now() - 10 * 60_000, takenAt: Date.now() - 8 * 60_000, escalatesAt: undefined } },
      },
      click: ["Уведомления", `Вызов принят: ${nameOf("3")}`],
    },
    { path: "/", name: "empty", data: { teams: { list: { teams: [], coordinator: true } } } }, // «Команд дежурств пока нет»
    { path: "/", name: "no-duty", data: { shifts: { now: null, inRange: [] }, calls: { latest: null }, swaps: { open: [] } } },
    { path: "/", name: "loading", data: { shifts: { inRange: pending } } },
  ],
});
