import { err, ok, type Result, type AppFailure, audience, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { internal } from "../_generated/api";
import { startsAt, todayIn } from "../shared/time";
import { REMIND_MS } from "./bookings";
import { LIMITS, ZONES } from "../shared/rooms";
import { employee, managesOffice } from "./lib/access";

/** Состав задают владелец и администраторы пространства: `pachca apps update-audience <id> officeAdmins --rules '[{"users":[12]}]'`. */
export const officeAdmins = audience({ name: "Администраторы офиса", docs: "Заводят офисы и переговорки, меняют и отменяют чужие брони" });

export const list = query({
  docs: "Офисы с их переговорками и может ли сотрудник их настраивать",
  callers: { ui: true },
  db: { read: ["offices", "rooms"] },
  args: {},
  handler: async (ctx) => {
    const actorResult = employee(ctx.actor);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    const offices = await ctx.db.query("offices").take(LIMITS.offices).unwrapOr([]);
    const withRooms = await Promise.all(
      offices.map(async (office) => {
        const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office._id)).take(LIMITS.rooms).unwrapOr([]);
        return { ...office, rooms: rooms.sort((a, b) => a.name.localeCompare(b.name, "ru")) };
      })
    );
    return ok({ offices: withRooms.sort((a, b) => a.name.localeCompare(b.name, "ru")), canManage: managesOffice(actor) });
  },
});

function cleanName(name: string): Result<string, AppFailure> {
  const clean = name.trim();
  if (!clean || clean.length > LIMITS.name) return err({ code: "bad_name", message: `Напишите название до ${LIMITS.name} символов` });
  return ok(clean);
}

function knownZone(offset: number): Result<number, AppFailure> {
  if (!ZONES.some((z) => z.value === String(offset))) return err({ code: "bad_zone", message: "Выберите пояс из списка" });
  return ok(offset);
}

function cleanRoom(room: { name: string; seats: number; screen: boolean; video: boolean }) {
  if (!Number.isInteger(room.seats) || room.seats < 1 || room.seats > LIMITS.seats) return err({ code: "bad_seats", message: `Вместимость от 1 до ${LIMITS.seats} человек` });
  const cleanNameResult = cleanName(room.name);
  if (cleanNameResult.isErr()) return err(cleanNameResult.error);
  return ok({ ...room, name: cleanNameResult.value });
}

const office = { name: v.string(), offset: v.number() };

export const addOffice = mutation({
  docs: "Заводит офис с его поясом",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["offices"] },
  args: office,
  returns: v.id("offices"),
  handler: async (ctx, { name, offset }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if ((await ctx.db.query("offices").take(LIMITS.offices).unwrapOr([])).length >= LIMITS.offices) return err({ code: "too_many", message: `Офисов не больше ${LIMITS.offices}` });
    const cleanNameResult = cleanName(name);
    if (cleanNameResult.isErr()) return err(cleanNameResult.error);
    const knownZoneResult = knownZone(offset);
    if (knownZoneResult.isErr()) return err(knownZoneResult.error);
    return ctx.db.insert("offices", { name: cleanNameResult.value, offset: knownZoneResult.value });
  },
});

export const updateOffice = mutation({
  docs: "Меняет название и пояс офиса. Новый пояс переносит напоминания будущих встреч",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["offices", "bookings"], read: ["rooms"] },
  schedules: { bot: [internal.remind.send] },
  args: { id: v.id("offices"), ...office },
  handler: async (ctx, { id, name, offset }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const was = await ctx.db.get("offices", id).unwrapOr(null);
    if (!was) return err({ code: "not_found", status: 404, message: "Офис не найден" });
    const cleanNameResult = cleanName(name);
    if (cleanNameResult.isErr()) return err(cleanNameResult.error);
    const knownZoneResult = knownZone(offset);
    if (knownZoneResult.isErr()) return err(knownZoneResult.error);
    const patchResult = await ctx.db.patch("offices", id, { name: cleanNameResult.value, offset: knownZoneResult.value });
    if (patchResult.isErr()) return err(patchResult.error);
    if (offset === was.offset) return ok();
    // Время брони записано по часам офиса: с другим поясом то же «10:00» наступает в другой момент, напоминание переезжает
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", id)).take(LIMITS.rooms).unwrapOr([]);
    const today = todayIn(Math.min(offset, was.offset));
    for (const room of rooms) {
      const soon = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room._id)).order("desc").take(LIMITS.perDay * 7).unwrapOr([]);
      for (const booking of soon.filter((b) => b.date >= today)) {
        if (booking.reminder) {
          const cancelResult = await ctx.schedules.cancel(booking.reminder);
          if (cancelResult.isErr()) return err(cancelResult.error);
        }
        const at = startsAt(booking.date, booking.start, offset) - REMIND_MS;
        const createResult = (at > Date.now()) ? await ctx.schedules.create({ name: "Напоминание о встрече", as: "bot", handler: internal.remind.send, args: { id: booking._id }, at }) : null;
        if (createResult && createResult.isErr()) return err(createResult.error);
        const reminder = createResult?.value;
        const patchResult2 = await ctx.db.patch("bookings", booking._id, { reminder: reminder ?? null });
        if (patchResult2.isErr()) return err(patchResult2.error);
      }
    }
    return ok();
  },
});

export const removeOffice = mutation({
  docs: "Удаляет офис без переговорок",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["offices"], read: ["rooms"] },
  args: { id: v.id("offices") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", id)).first().unwrapOr(null)) {
      return err({ code: "has_rooms", status: 409, message: "Сначала удалите переговорки этого офиса" });
    }
    if (await ctx.db.get("offices", id).unwrapOr(null)) {
      const deleteResult = await ctx.db.delete("offices", id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});

const room = { name: v.string(), seats: v.number(), screen: v.boolean(), video: v.boolean() };

export const addRoom = mutation({
  docs: "Заводит переговорку в офисе: название, вместимость, экран и ВКС",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["rooms"], read: ["offices"] },
  args: { office: v.id("offices"), ...room },
  returns: v.id("rooms"),
  handler: async (ctx, { office, ...args }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("offices", office).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Офис не найден" });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms).unwrapOr([]);
    if (rooms.length >= LIMITS.rooms) return err({ code: "too_many", message: `В офисе не больше ${LIMITS.rooms} переговорок` });
    const cleanRoomResult = cleanRoom(args);
    if (cleanRoomResult.isErr()) return err(cleanRoomResult.error);
    return ctx.db.insert("rooms", { office, ...cleanRoomResult.value });
  },
});

export const updateRoom = mutation({
  docs: "Меняет название, вместимость и технику переговорки. Уже назначенные встречи остаются",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["rooms"] },
  args: { id: v.id("rooms"), ...room },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("rooms", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Переговорка не найдена" });
    const cleanRoomResult = cleanRoom(args);
    if (cleanRoomResult.isErr()) return err(cleanRoomResult.error);
    const patchResult = await ctx.db.patch("rooms", id, cleanRoomResult.value);
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const removeRoom = mutation({
  docs: "Удаляет переговорку без будущих броней вместе с прошедшими",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["rooms", "bookings", "guests"], read: ["offices"] },
  args: { id: v.id("rooms") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const room = await ctx.db.get("rooms", id).unwrapOr(null);
    if (!room) return ok();
    const office = await ctx.db.get("offices", room.office).unwrapOr(null);
    // Брони идут по дате: последняя показывает, есть ли будущие
    const last = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", id)).order("desc").first().unwrapOr(null);
    if (last && office && last.date >= todayIn(office.offset)) {
      return err({ code: "has_bookings", status: 409, message: "В переговорке есть будущие брони. Отмените их или дождитесь, когда пройдут" });
    }
    const past = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", id)).take(500).unwrapOr([]);
    for (const booking of past) {
      const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", booking._id)).take(LIMITS.guests).unwrapOr([]);
      for (const guest of guests) {
        const deleteResult = await ctx.db.delete("guests", guest._id);
        if (deleteResult.isErr()) return err(deleteResult.error);
      }
      const deleteResult2 = await ctx.db.delete("bookings", booking._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    const deleteResult3 = await ctx.db.delete("rooms", id);
    if (deleteResult3.isErr()) return err(deleteResult3.error);
    return ok();
  },
});
