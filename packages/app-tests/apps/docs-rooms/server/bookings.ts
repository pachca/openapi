import { AppError, v, type Actor, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { query, mutation, type Ctx } from "../_generated/server";
import { addDays, isDate } from "../shared/dates";
import { isTime, minutes, overlaps, startsAt, todayIn } from "../shared/time";
import { LIMITS } from "../shared/rooms";
import { employee, managesOffice } from "./lib/access";
import { membersOf } from "./people";

/** За сколько до начала бот напоминает о встрече. */
export const REMIND_MS = 10 * 60_000;

/** Бронь меняет и отменяет её автор, а ещё администратор офиса. */
const canChange = (actor: Actor, booking: { author: string }) => booking.author === actor.id || managesOffice(actor);

type Read = Ctx<{ db: { read: ["offices", "rooms", "bookings"] } }>;

/** Переговорка и её офис, иначе отказ. */
async function placeOf(ctx: Read, id: Id<"rooms">) {
  const room = await ctx.db.get("rooms", id);
  const office = room && (await ctx.db.get("offices", room.office));
  if (!room || !office) throw new AppError("Переговорка не найдена", { code: "not_found", status: 404 });
  return { room, office };
}

/** Брони переговорки на один день по порядку начала. */
async function dayOf(ctx: Read, room: Id<"rooms">, date: string) {
  const list = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room).eq("date", date)).take(LIMITS.perDay);
  return list.sort((a, b) => a.start.localeCompare(b.start));
}

type Draft = { room: Id<"rooms">; date: string; start: string; end: string; title: string; guests: string[] };

/** Проверяет бронь целиком: время, вместимость и что переговорка свободна. `except` это бронь, которую меняют. */
async function check(ctx: Read, author: string, draft: Draft, except?: Id<"bookings">) {
  const { room, office } = await placeOf(ctx, draft.room);
  const title = draft.title.trim();
  if (!title || title.length > LIMITS.title) throw new AppError(`Напишите тему до ${LIMITS.title} символов`, { code: "bad_title" });
  const { date, start, end } = draft;
  if (!isDate(date) || !isTime(start) || !isTime(end) || start >= end) throw new AppError("Проверьте день и время: конец позже начала", { code: "bad_time" });
  if (minutes(end) - minutes(start) > LIMITS.hours * 60) throw new AppError(`Встреча не дольше ${LIMITS.hours} часов`, { code: "too_long" });
  if (startsAt(date, start, office.offset) <= Date.now()) throw new AppError("Это время уже прошло", { code: "past" });
  if (date > addDays(todayIn(office.offset), LIMITS.ahead)) throw new AppError(`Забронировать можно на ${LIMITS.ahead} дней вперёд`, { code: "too_far" });
  const guests = [...new Set(draft.guests)].filter((id) => id !== author);
  if (guests.some((id) => !/^\d+$/.test(id))) throw new AppError("Выберите участников из списка", { code: "bad_guests" });
  if (guests.length > LIMITS.guests) throw new AppError(`Участников не больше ${LIMITS.guests}`, { code: "too_many" });
  if (guests.length + 1 > room.seats) {
    throw new AppError(`В «${room.name}» помещается ${room.seats}, а на встрече ${guests.length + 1} вместе с вами. Выберите переговорку побольше`, { code: "too_many_people" });
  }
  const taken = (await dayOf(ctx, room._id, date)).find((other) => other._id !== except && overlaps(other, { start, end }));
  if (taken) throw new AppError(`«${room.name}» занята с ${taken.start} до ${taken.end}: ${taken.title}`, { code: "taken", status: 409 });
  return { room, office, title, guests };
}

/** Ставит напоминание за 10 минут до начала. Если до начала меньше, бот не пишет: встреча вот-вот. */
async function remindAt(ctx: Ctx<{ db: { write: ["bookings"] }; schedules: { bot: [typeof internal.remind.send] } }>, id: Id<"bookings">, at: number) {
  const reminder = at - REMIND_MS > Date.now() ? await ctx.schedules.create({ name: "Напоминание о встрече", as: "bot", handler: internal.remind.send, args: { id }, at: at - REMIND_MS }) : undefined;
  await ctx.db.patch("bookings", id, { reminder: reminder ?? null });
}

const draft = {
  room: v.id("rooms"),
  date: v.string().describe("День, ГГГГ-ММ-ДД"),
  start: v.string().describe("Начало по времени офиса, ЧЧ:ММ"),
  end: v.string().describe("Конец по времени офиса, ЧЧ:ММ"),
  title: v.string(),
  guests: v.array(v.string()).describe("Id участников в Пачке, без автора"),
};

export const day = query({
  docs: "Брони всех переговорок офиса на один день, свои отмечены",
  callers: { ui: true },
  db: { read: ["offices", "rooms", "bookings", "guests"] },
  args: { office: v.id("offices"), date: v.string() },
  handler: async (ctx, { office, date }) => {
    const { id: me } = employee(ctx.actor);
    if (!isDate(date)) throw new AppError("Такого дня нет", { code: "bad_date" });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms);
    const bookings = (await Promise.all(rooms.map((room) => dayOf(ctx, room._id, date)))).flat();
    // Где сотрудник участник: его строки в этот день
    const invited = await ctx.db.query("guests").withIndex("by_user", (q) => q.eq("userId", me).eq("date", date)).take(LIMITS.perDay);
    const mine = new Set(invited.map((guest) => guest.booking));
    return bookings.map(({ _id, room, title, date, start, end, author }) => ({ _id, room, title, date, start, end, mine: author === me || mine.has(_id) }));
  },
});

export const get = query({
  docs: "Бронь с переговоркой, автором и участниками",
  callers: { ui: true },
  db: { read: ["offices", "rooms", "bookings", "guests", "people"] },
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const actor = employee(ctx.actor);
    const booking = await ctx.db.get("bookings", id);
    if (!booking) return null; // бронь отменили
    const { room, office } = await placeOf(ctx, booking.room);
    const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests);
    const members = await membersOf(ctx, [booking.author, ...guests.map((g) => g.userId)]);
    const person = (userId: string) => ({ id: userId, ...members.get(userId)! });
    return {
      ...booking,
      roomName: room.name,
      office: office._id,
      officeName: office.name,
      author: person(booking.author),
      guests: guests.map((g) => person(g.userId)),
      canChange: canChange(actor, booking),
    };
  },
});

export const mine = query({
  docs: "Ближайшие встречи сотрудника с дня `from`: где он автор или участник",
  callers: { ui: true },
  db: { read: ["offices", "rooms", "bookings", "guests"] },
  args: { from: v.string().describe("Первый день, ГГГГ-ММ-ДД") },
  handler: async (ctx, { from }) => {
    const actor = employee(ctx.actor);
    // С конца: свежие брони первыми, прошедшие отбрасываем
    const own = await ctx.db.query("bookings").withIndex("by_author", (q) => q.eq("author", actor.id)).order("desc").take(100);
    const invited = await ctx.db.query("guests").withIndex("by_user", (q) => q.eq("userId", actor.id)).order("desc").take(100);
    const ids = new Set([...own.filter((b) => b.date >= from).map((b) => b._id), ...invited.filter((g) => g.date >= from).map((g) => g.booking)]);
    const found = (await Promise.all([...ids].map((id) => ctx.db.get("bookings", id)))).filter((b) => b !== null);
    const soon = found.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)).slice(0, 50);
    const places = new Map<Id<"rooms">, { roomName: string; officeName: string; offset: number }>();
    for (const b of soon) {
      if (places.has(b.room)) continue;
      const { room, office } = await placeOf(ctx, b.room);
      places.set(b.room, { roomName: room.name, officeName: office.name, offset: office.offset });
    }
    // Закончившиеся сегодня встречи уже не ближайшие: конец по часам офиса
    return soon
      .filter((b) => startsAt(b.date, b.end, places.get(b.room)!.offset) > Date.now())
      .map((b) => {
        const { roomName, officeName } = places.get(b.room)!;
        return { ...b, roomName, officeName, canChange: canChange(actor, b) };
      });
  },
});

export const free = query({
  docs: "Свободные переговорки офиса на это время, где поместятся `seats` человек: от маленьких к большим",
  callers: { ui: true },
  db: { read: ["rooms", "bookings"] },
  args: { office: v.id("offices"), date: v.string(), start: v.string(), end: v.string(), seats: v.number() },
  handler: async (ctx, { office, date, start, end, seats }) => {
    employee(ctx.actor);
    if (!isDate(date) || !isTime(start) || !isTime(end) || start >= end) throw new AppError("Проверьте день и время", { code: "bad_time" });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms);
    const fit = rooms.filter((room) => room.seats >= seats);
    const busy = await Promise.all(
      fit.map(async (room) => {
        const day = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room._id).eq("date", date)).take(LIMITS.perDay);
        return day.some((b) => overlaps(b, { start, end }));
      })
    );
    return fit.filter((_, i) => !busy[i]).sort((a, b) => a.seats - b.seats || a.name.localeCompare(b.name, "ru"));
  },
});

export const add = mutation({
  docs: "Бронирует переговорку, если она свободна и все поместятся, и ставит напоминание за 10 минут до начала",
  callers: { ui: true },
  db: { write: ["bookings", "guests"], read: ["offices", "rooms"] },
  schedules: { bot: [internal.remind.send] },
  args: draft,
  returns: v.id("bookings"),
  handler: async (ctx, args): Promise<Id<"bookings">> => {
    const { id: author } = employee(ctx.actor);
    const { room, office, title, guests } = await check(ctx, author, args);
    const { date, start, end } = args;
    const id = await ctx.db.insert("bookings", { room: room._id, date, start, end, title, author });
    for (const userId of guests) await ctx.db.insert("guests", { booking: id, userId, date });
    await remindAt(ctx, id, startsAt(date, start, office.offset));
    return id;
  },
});

export const update = mutation({
  docs: "Меняет тему, переговорку, время и участников брони и переносит напоминание",
  callers: { ui: true },
  db: { write: ["bookings", "guests"], read: ["offices", "rooms"] },

  schedules: { bot: [internal.remind.send] },
  args: { id: v.id("bookings"), ...draft },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    const actor = employee(ctx.actor);
    const booking = await ctx.db.get("bookings", id);
    if (!booking) throw new AppError("Бронь уже отменили", { code: "not_found", status: 404 });
    if (!canChange(actor, booking)) throw new AppError("Бронь меняет её автор", { code: "forbidden", status: 403 });
    const { room, office, title, guests } = await check(ctx, booking.author, args, id);
    const { date, start, end } = args;
    await dropGuests(ctx, id);
    for (const userId of guests) await ctx.db.insert("guests", { booking: id, userId, date });
    await ctx.db.patch("bookings", id, { room: room._id, date, start, end, title });
    if (booking.reminder) await ctx.schedules.cancel(booking.reminder);
    await remindAt(ctx, id, startsAt(date, start, office.offset));
  },
});

async function dropGuests(ctx: Ctx<{ db: { write: ["guests"] } }>, id: Id<"bookings">) {
  const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests);
  for (const guest of guests) await ctx.db.delete("guests", guest._id);
}

export const cancel = mutation({
  docs: "Отменяет бронь и её напоминание",
  callers: { ui: true },
  db: { write: ["bookings", "guests"] },

  args: { id: v.id("bookings") },
  handler: async (ctx, { id }): Promise<void> => {
    const actor = employee(ctx.actor);
    const booking = await ctx.db.get("bookings", id);
    if (!booking) return; // уже отменили
    if (!canChange(actor, booking)) throw new AppError("Бронь отменяет её автор", { code: "forbidden", status: 403 });
    await dropGuests(ctx, id);
    if (booking.reminder) await ctx.schedules.cancel(booking.reminder);
    await ctx.db.delete("bookings", id);
  },
});

/** Для напоминания: тема, переговорка, время и кому писать. */
export const byId = query({
  docs: "Бронь для напоминания: тема, переговорка, время, автор и участники",
  db: { read: ["rooms", "bookings", "guests"] },
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const booking = await ctx.db.get("bookings", id);
    if (!booking) return null;
    const room = await ctx.db.get("rooms", booking.room);
    const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests);
    return { title: booking.title, start: booking.start, end: booking.end, roomName: room?.name ?? "", people: [booking.author, ...guests.map((g) => g.userId)] };
  },
});
