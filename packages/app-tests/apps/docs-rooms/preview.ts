import { day, definePreview, fail, file, pending } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { addDays } from "./shared/dates";
import { overlaps } from "./shared/time";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя ломает узкую вёрстку, поэтому оно среди участников. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Тимур Галиев"],
  ["4", "Анна Смирнова"],
  ["5", "Лев Ковалёв"],
  ["6", "Ольга Сергеева"],
]);
const person = (id: string) => ({ id, name: people.get(id) ?? "Сотрудник", src: ["1", "3"].includes(id) ? file(`${id}.png`).url : undefined });

const offices = [
  { _id: 1, _creationTime: 0, name: "Москва · 3 этаж", offset: 180 },
  { _id: 2, _creationTime: 0, name: "Екатеринбург", offset: 300 },
];
const rooms = [
  { _id: 1, _creationTime: 0, office: 1, name: "Маяк", seats: 4, screen: true, video: false },
  { _id: 2, _creationTime: 0, office: 1, name: "Орбита", seats: 6, screen: true, video: true },
  { _id: 3, _creationTime: 0, office: 1, name: "Космос", seats: 12, screen: true, video: true },
  { _id: 4, _creationTime: 0, office: 2, name: "Тайга", seats: 10, screen: true, video: true },
  { _id: 5, _creationTime: 0, office: 2, name: "Волна", seats: 8, screen: false, video: true },
];

let next = 20;
/** Плотный день «Маяка» сегодня: встречи впритык, длинная тема, свои и чужие. У «Орбиты» и «Космоса» день свободнее, есть окна. */
const bookings: { _id: number; _creationTime: number; room: number; date: string; start: string; end: string; title: string; author: string; guests: string[] }[] = [
  { _id: 1, _creationTime: 0, room: 1, date: day(0), start: "09:00", end: "09:30", title: "Планёрка", author: "3", guests: ["1", "4"] },
  { _id: 2, _creationTime: 0, room: 1, date: day(0), start: "10:00", end: "11:00", title: "Интервью с дизайнером", author: "1", guests: ["5"] },
  { _id: 3, _creationTime: 0, room: 1, date: day(0), start: "11:00", end: "12:30", title: "Разбор продаж за квартал с отделом продаж и маркетинга", author: "2", guests: ["4", "5"] },
  { _id: 4, _creationTime: 0, room: 1, date: day(0), start: "13:00", end: "14:00", title: "Созвон с подрядчиком", author: "4", guests: [] },
  { _id: 5, _creationTime: 0, room: 1, date: day(0), start: "14:00", end: "15:00", title: "Демо нового экрана", author: "1", guests: ["2", "3", "4"] },
  { _id: 6, _creationTime: 0, room: 1, date: day(0), start: "15:30", end: "17:00", title: "Ретро спринта", author: "5", guests: ["1"] },
  { _id: 7, _creationTime: 0, room: 1, date: day(0), start: "17:00", end: "18:00", title: "Один на один", author: "6", guests: [] },
  { _id: 8, _creationTime: 0, room: 1, date: day(1), start: "09:00", end: "09:30", title: "Планёрка", author: "3", guests: ["1", "4"] },
  { _id: 9, _creationTime: 0, room: 1, date: day(2), start: "12:00", end: "14:00", title: "Обучение новичков", author: "6", guests: ["5"] },
  { _id: 10, _creationTime: 0, room: 1, date: day(-1), start: "16:00", end: "17:00", title: "Созвон с клиентом", author: "4", guests: [] },
  { _id: 11, _creationTime: 0, room: 2, date: day(0), start: "10:00", end: "11:30", title: "Дизайн-ревью", author: "4", guests: ["1"] },
  { _id: 12, _creationTime: 0, room: 2, date: day(1), start: "16:00", end: "17:00", title: "Встреча с клиентом", author: "1", guests: ["3"] },
  { _id: 13, _creationTime: 0, room: 3, date: day(0), start: "12:00", end: "13:00", title: "Общая встреча", author: "3", guests: ["1", "2", "4", "5", "6"] },
  { _id: 15, _creationTime: 0, room: 2, date: day(0), start: "13:00", end: "14:30", title: "Интервью", author: "3", guests: [] },
  { _id: 16, _creationTime: 0, room: 2, date: day(0), start: "16:00", end: "17:00", title: "Демо", author: "2", guests: ["1"] },
  { _id: 17, _creationTime: 0, room: 3, date: day(0), start: "09:30", end: "11:00", title: "Дизайн", author: "5", guests: [] },
  { _id: 18, _creationTime: 0, room: 3, date: day(0), start: "15:00", end: "16:30", title: "Ретро", author: "6", guests: [] },
  { _id: 14, _creationTime: 0, room: 4, date: day(3), start: "11:00", end: "12:30", title: "Стратегия на год", author: "2", guests: ["1"] },
];

const roomOf = (id: number) => rooms.find((r) => r._id === id)!;
const officeOf = (id: number) => offices.find((o) => o._id === id)!;
const manages = (actor: { audiences: readonly string[] }) => actor.audiences.includes("officeAdmins");

/** Те же отказы, что у сервера: вместимость и занятое время. */
const refusal = (b: { room: number; date: string; start: string; end: string; guests: string[] }, author: string, except?: number) => {
  if (b.start >= b.end) return fail("bad_time", "Проверьте день и время: конец позже начала");
  const room = roomOf(b.room);
  const count = new Set([author, ...b.guests]).size;
  if (count > room.seats) return fail("too_many_people", `В «${room.name}» помещается ${room.seats}, а на встрече ${count} вместе с вами. Выберите переговорку побольше`);
  const taken = bookings.find((x) => x._id !== except && x.room === b.room && x.date === b.date && overlaps(x, b));
  if (taken) return fail("taken", `«${room.name}» занята с ${taken.start} до ${taken.end}: ${taken.title}`, 409);
};

export default definePreview(api, {
  actor: { id: "1", role: "user" },
  time: "08:30",
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь оно уже в примерах
    },
    team: {
      list: () => [...people.keys()].map(person).sort((a, b) => a.name.localeCompare(b.name, "ru")),
      refresh: () => {},
    },
    offices: {
      list: (_args, { actor }) => ({ offices: offices.map((o) => ({ ...o, rooms: rooms.filter((r) => r.office === o._id) })), canManage: manages(actor) }),
      addOffice: ({ name, offset }) => {
        offices.push({ _id: next, _creationTime: Date.now(), name, offset });
        return next++;
      },
      updateOffice: ({ id, name, offset }) => void Object.assign(officeOf(id), { name, offset }),
      removeOffice: ({ id }) => {
        if (rooms.some((r) => r.office === id)) return fail("has_rooms", "Сначала удалите переговорки этого офиса", 409);
        offices.splice(offices.indexOf(officeOf(id)), 1);
      },
      addRoom: (args) => {
        rooms.push({ _id: next, _creationTime: Date.now(), ...args });
        return next++;
      },
      updateRoom: ({ id, ...args }) => void Object.assign(roomOf(id), args),
      removeRoom: ({ id }) => {
        if (bookings.some((b) => b.room === id && b.date >= day(0))) return fail("has_bookings", "В переговорке есть будущие брони. Отмените их или дождитесь, когда пройдут", 409);
        rooms.splice(rooms.indexOf(roomOf(id)), 1);
      },
    },
    bookings: {
      day: ({ office, date }, { actor }) =>
        bookings
          .filter((b) => roomOf(b.room).office === office && b.date === date)
          .map(({ _id, room, title, date, start, end, author, guests }) => ({ _id, room, title, date, start, end, mine: author === actor.id || guests.includes(actor.id) })),
      get: ({ id }, { actor }) => {
        const b = bookings.find((x) => x._id === id);
        if (!b) return null;
        const room = roomOf(b.room);
        const office = officeOf(room.office);
        return { ...b, roomName: room.name, office: office._id, officeName: office.name, author: person(b.author), guests: b.guests.map(person), canChange: b.author === actor.id || manages(actor) };
      },
      mine: ({ from }, { actor }) =>
        bookings
          .filter((b) => b.date >= from && (b.author === actor.id || b.guests.includes(actor.id)))
          .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
          .map(({ guests: _, ...b }) => {
            const room = roomOf(b.room);
            return { ...b, roomName: room.name, officeName: officeOf(room.office).name, canChange: b.author === actor.id || manages(actor) };
          }),
      free: ({ office, date, start, end, seats }) =>
        rooms
          .filter((r) => r.office === office && r.seats >= seats && !bookings.some((b) => b.room === r._id && b.date === date && overlaps(b, { start, end })))
          .sort((a, b) => a.seats - b.seats),
      add: (args, { actor }) => {
        const wrong = refusal(args, actor.id);
        if (wrong) return wrong;
        bookings.push({ _id: next, _creationTime: Date.now(), ...args, author: actor.id });
        return next++;
      },
      update: ({ id, ...args }) => {
        const found = bookings.find((b) => b._id === id);
        if (!found) return fail("not_found", "Бронь уже отменили", 404);
        const wrong = refusal(args, found.author, id);
        if (wrong) return wrong;
        Object.assign(found, args);
      },
      cancel: ({ id }) => {
        const i = bookings.findIndex((b) => b._id === id);
        if (i >= 0) bookings.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/book", name: "day" },
    { path: "/book", name: "new", click: ["Забронировать"] },
    { path: "/book", name: "find", click: ["Найти свободную"] },
    { path: "/book/5", name: "booking" }, // своя бронь: участники, «Изменить» и отмена
    { path: "/book/3", name: "other" }, // чужая: только посмотреть
    { path: "/book/5", name: "edit", click: ["Изменить"] },
    { path: "/meetings", name: "meetings" },
    { path: "/meetings", name: "meetings-empty", data: { bookings: { mine: [] } } },
    { path: "/book", name: "day-admin", actor: { id: "1", role: "user", audiences: ["officeAdmins"] } }, // в шапке кнопка «Настройки»
    { path: "/settings", name: "settings", actor: { id: "1", role: "user", audiences: ["officeAdmins"] } },
    { path: "/settings", name: "room-form", actor: { id: "1", role: "user", audiences: ["officeAdmins"] }, click: ["Переговорка"] },
    { path: "/settings", name: "settings-locked" }, // вне аудитории «Администраторы офиса»: кнопки нет, по адресу замок
    { path: "/book", name: "empty", data: { offices: { list: { offices: [], canManage: true } } } },
    { path: "/book", name: "loading", data: { bookings: { day: pending } } },
  ],
});
