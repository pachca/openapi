import { err, ok, type Result, type AppFailure, v, type Actor, type Id } from "@pachca/app-sdk/server";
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
  const room = await ctx.db.get("rooms", id).unwrapOr(null);
  const office = room && (await ctx.db.get("offices", room.office).unwrapOr(null));
  if (!room || !office) return err({ code: "not_found", status: 404, message: "Переговорка не найдена" });
  return ok({ room, office });
}

/** Брони переговорки на один день по порядку начала. */
async function dayOf(ctx: Read, room: Id<"rooms">, date: string) {
  const list = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room).eq("date", date)).take(LIMITS.perDay).unwrapOr([]);
  return list.sort((a, b) => a.start.localeCompare(b.start));
}

type Draft = { room: Id<"rooms">; date: string; start: string; end: string; title: string; guests: string[] };

/** Проверяет бронь целиком: время, вместимость и что переговорка свободна. `except` это бронь, которую меняют. */
async function check(ctx: Read, author: string, draft: Draft, except?: Id<"bookings">) {
  const placeOfResult = await placeOf(ctx, draft.room);
  if (placeOfResult.isErr()) return err(placeOfResult.error);
  const { room, office } = placeOfResult.value;
  const title = draft.title.trim();
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Напишите тему до ${LIMITS.title} символов` });
  const { date, start, end } = draft;
  if (!isDate(date) || !isTime(start) || !isTime(end) || start >= end) return err({ code: "bad_time", message: "Проверьте день и время: конец позже начала" });
  if (minutes(end) - minutes(start) > LIMITS.hours * 60) return err({ code: "too_long", message: `Встреча не дольше ${LIMITS.hours} часов` });
  if (startsAt(date, start, office.offset) <= Date.now()) return err({ code: "past", message: "Это время уже прошло" });
  if (date > addDays(todayIn(office.offset), LIMITS.ahead)) return err({ code: "too_far", message: `Забронировать можно на ${LIMITS.ahead} дней вперёд` });
  const guests = [...new Set(draft.guests)].filter((id) => id !== author);
  if (guests.some((id) => !/^\d+$/.test(id))) return err({ code: "bad_guests", message: "Выберите участников из списка" });
  if (guests.length > LIMITS.guests) return err({ code: "too_many", message: `Участников не больше ${LIMITS.guests}` });
  if (guests.length + 1 > room.seats) {
    return err({ code: "too_many_people", message: `В «${room.name}» помещается ${room.seats}, а на встрече ${guests.length + 1} вместе с вами. Выберите переговорку побольше` });
  }
  const taken = (await dayOf(ctx, room._id, date)).find((other) => other._id !== except && overlaps(other, { start, end }));
  if (taken) return err({ code: "taken", status: 409, message: `«${room.name}» занята с ${taken.start} до ${taken.end}: ${taken.title}` });
  return ok({ room, office, title, guests });
}

/** Ставит напоминание за 10 минут до начала. Если до начала меньше, бот не пишет: встреча вот-вот. */
async function remindAt(ctx: Ctx<{ db: { write: ["bookings"] }; schedules: { bot: [typeof internal.remind.send] } }>, id: Id<"bookings">, at: number) {
  const createResult = (at - REMIND_MS > Date.now()) ? await ctx.schedules.create({ name: "Напоминание о встрече", as: "bot", handler: internal.remind.send, args: { id }, at: at - REMIND_MS }) : null;
  if (createResult && createResult.isErr()) return err(createResult.error);
  const reminder = createResult?.value;
  const patchResult = await ctx.db.patch("bookings", id, { reminder: reminder ?? null });
  if (patchResult.isErr()) return err(patchResult.error);
  return ok();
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: me } = employeeResult.value;
    if (!isDate(date)) return err({ code: "bad_date", message: "Такого дня нет" });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms).unwrapOr([]);
    const bookings = (await Promise.all(rooms.map((room) => dayOf(ctx, room._id, date)))).flat();
    // Где сотрудник участник: его строки в этот день
    const invited = await ctx.db.query("guests").withIndex("by_user", (q) => q.eq("userId", me).eq("date", date)).take(LIMITS.perDay).unwrapOr([]);
    const mine = new Set(invited.map((guest) => guest.booking));
    return ok(bookings.map(({ _id, room, title, date, start, end, author }) => ({ _id, room, title, date, start, end, mine: author === me || mine.has(_id) })));
  },
});

export const get = query({
  docs: "Бронь с переговоркой, автором и участниками",
  callers: { ui: true },
  db: { read: ["offices", "rooms", "bookings", "guests", "people"] },
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const actorResult = employee(ctx.actor);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    const booking = await ctx.db.get("bookings", id).unwrapOr(null);
    if (!booking) return ok(null); // бронь отменили
    const placeOfResult = await placeOf(ctx, booking.room);
    if (placeOfResult.isErr()) return err(placeOfResult.error);
    const { room, office } = placeOfResult.value;
    const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests).unwrapOr([]);
    const members = await membersOf(ctx, [booking.author, ...guests.map((g) => g.userId)]);
    const person = (userId: string) => ({ id: userId, ...members.get(userId)! });
    return ok({
      ...booking,
      roomName: room.name,
      office: office._id,
      officeName: office.name,
      author: person(booking.author),
      guests: guests.map((g) => person(g.userId)),
      canChange: canChange(actor, booking),
    });
  },
});

export const mine = query({
  docs: "Ближайшие встречи сотрудника с дня `from`: где он автор или участник",
  callers: { ui: true },
  db: { read: ["offices", "rooms", "bookings", "guests"] },
  args: { from: v.string().describe("Первый день, ГГГГ-ММ-ДД") },
  handler: async (ctx, { from }) => {
    const actorResult = employee(ctx.actor);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    // С конца: свежие брони первыми, прошедшие отбрасываем
    const own = await ctx.db.query("bookings").withIndex("by_author", (q) => q.eq("author", actor.id)).order("desc").take(100).unwrapOr([]);
    const invited = await ctx.db.query("guests").withIndex("by_user", (q) => q.eq("userId", actor.id)).order("desc").take(100).unwrapOr([]);
    const ids = new Set([...own.filter((b) => b.date >= from).map((b) => b._id), ...invited.filter((g) => g.date >= from).map((g) => g.booking)]);
    const found = (await Promise.all([...ids].map((id) => ctx.db.get("bookings", id).unwrapOr(null)))).filter((b) => b !== null);
    const soon = found.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)).slice(0, 50);
    const places = new Map<Id<"rooms">, { roomName: string; officeName: string; offset: number }>();
    for (const b of soon) {
      if (places.has(b.room)) continue;
      const placeOfResult = await placeOf(ctx, b.room);
      if (placeOfResult.isErr()) return err(placeOfResult.error);
      const { room, office } = placeOfResult.value;
      places.set(b.room, { roomName: room.name, officeName: office.name, offset: office.offset });
    }
    // Закончившиеся сегодня встречи уже не ближайшие: конец по часам офиса
    return ok(soon
      .filter((b) => startsAt(b.date, b.end, places.get(b.room)!.offset) > Date.now())
      .map((b) => {
        const { roomName, officeName } = places.get(b.room)!;
        return { ...b, roomName, officeName, canChange: canChange(actor, b) };
      }));
  },
});

export const free = query({
  docs: "Свободные переговорки офиса на это время, где поместятся `seats` человек: от маленьких к большим",
  callers: { ui: true },
  db: { read: ["rooms", "bookings"] },
  args: { office: v.id("offices"), date: v.string(), start: v.string(), end: v.string(), seats: v.number() },
  handler: async (ctx, { office, date, start, end, seats }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!isDate(date) || !isTime(start) || !isTime(end) || start >= end) return err({ code: "bad_time", message: "Проверьте день и время" });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms).unwrapOr([]);
    const fit = rooms.filter((room) => room.seats >= seats);
    const busy = await Promise.all(
      fit.map(async (room) => {
        const day = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room._id).eq("date", date)).take(LIMITS.perDay).unwrapOr([]);
        return day.some((b) => overlaps(b, { start, end }));
      })
    );
    return ok(fit.filter((_, i) => !busy[i]).sort((a, b) => a.seats - b.seats || a.name.localeCompare(b.name, "ru")));
  },
});

export const add = mutation({
  docs: "Бронирует переговорку, если она свободна и все поместятся, и ставит напоминание за 10 минут до начала",
  callers: { ui: true },
  db: { write: ["bookings", "guests"], read: ["offices", "rooms"] },
  schedules: { bot: [internal.remind.send] },
  args: draft,
  returns: v.id("bookings"),
  handler: async (ctx, args): Promise<Result<Id<"bookings">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: author } = employeeResult.value;
    const checkResult = await check(ctx, author, args);
    if (checkResult.isErr()) return err(checkResult.error);
    const { room, office, title, guests } = checkResult.value;
    const { date, start, end } = args;
    const idResult = await ctx.db.insert("bookings", { room: room._id, date, start, end, title, author });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const userId of guests) {
      const insertResult = await ctx.db.insert("guests", { booking: id, userId, date });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    const remindAtResult = await remindAt(ctx, id, startsAt(date, start, office.offset));
    if (remindAtResult.isErr()) return err(remindAtResult.error);
    return ok(id);
  },
});

export const update = mutation({
  docs: "Меняет тему, переговорку, время и участников брони и переносит напоминание",
  callers: { ui: true },
  db: { write: ["bookings", "guests"], read: ["offices", "rooms"] },

  schedules: { bot: [internal.remind.send] },
  args: { id: v.id("bookings"), ...draft },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const actorResult = employee(ctx.actor);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    const booking = await ctx.db.get("bookings", id).unwrapOr(null);
    if (!booking) return err({ code: "not_found", status: 404, message: "Бронь уже отменили" });
    if (!canChange(actor, booking)) return err({ code: "forbidden", status: 403, message: "Бронь меняет её автор" });
    const checkResult = await check(ctx, booking.author, args, id);
    if (checkResult.isErr()) return err(checkResult.error);
    const { room, office, title, guests } = checkResult.value;
    const { date, start, end } = args;
    const dropGuestsResult = await dropGuests(ctx, id);
    if (dropGuestsResult.isErr()) return err(dropGuestsResult.error);
    for (const userId of guests) {
      const insertResult = await ctx.db.insert("guests", { booking: id, userId, date });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    const patchResult = await ctx.db.patch("bookings", id, { room: room._id, date, start, end, title });
    if (patchResult.isErr()) return err(patchResult.error);
    if (booking.reminder) {
      const cancelResult = await ctx.schedules.cancel(booking.reminder);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const remindAtResult = await remindAt(ctx, id, startsAt(date, start, office.offset));
    if (remindAtResult.isErr()) return err(remindAtResult.error);
    return ok();
  },
});

async function dropGuests(ctx: Ctx<{ db: { write: ["guests"] } }>, id: Id<"bookings">) {
  const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests).unwrapOr([]);
  for (const guest of guests) {
    const deleteResult = await ctx.db.delete("guests", guest._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
  }
  return ok();
}

export const cancel = mutation({
  docs: "Отменяет бронь и её напоминание",
  callers: { ui: true },
  db: { write: ["bookings", "guests"] },

  args: { id: v.id("bookings") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const actorResult = employee(ctx.actor);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    const booking = await ctx.db.get("bookings", id).unwrapOr(null);
    if (!booking) return ok(); // уже отменили
    if (!canChange(actor, booking)) return err({ code: "forbidden", status: 403, message: "Бронь отменяет её автор" });
    const dropGuestsResult = await dropGuests(ctx, id);
    if (dropGuestsResult.isErr()) return err(dropGuestsResult.error);
    if (booking.reminder) {
      const cancelResult = await ctx.schedules.cancel(booking.reminder);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const deleteResult = await ctx.db.delete("bookings", id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

/** Для напоминания: тема, переговорка, время и кому писать. */
export const byId = query({
  docs: "Бронь для напоминания: тема, переговорка, время, автор и участники",
  db: { read: ["rooms", "bookings", "guests"] },
  args: { id: v.id("bookings") },
  handler: async (ctx, { id }) => {
    const booking = await ctx.db.get("bookings", id).unwrapOr(null);
    if (!booking) return ok(null);
    const room = await ctx.db.get("rooms", booking.room).unwrapOr(null);
    const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", id)).take(LIMITS.guests).unwrapOr([]);
    return ok({ title: booking.title, start: booking.start, end: booking.end, roomName: room?.name ?? "", people: [booking.author, ...guests.map((g) => g.userId)] });
  },
});
