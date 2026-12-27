import { AppError, audience, v } from "@pachca/app-sdk/server";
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
    const actor = employee(ctx.actor);
    const offices = await ctx.db.query("offices").take(LIMITS.offices);
    const withRooms = await Promise.all(
      offices.map(async (office) => {
        const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office._id)).take(LIMITS.rooms);
        return { ...office, rooms: rooms.sort((a, b) => a.name.localeCompare(b.name, "ru")) };
      })
    );
    return { offices: withRooms.sort((a, b) => a.name.localeCompare(b.name, "ru")), canManage: managesOffice(actor) };
  },
});

function cleanName(name: string): string {
  const clean = name.trim();
  if (!clean || clean.length > LIMITS.name) throw new AppError(`Напишите название до ${LIMITS.name} символов`, { code: "bad_name" });
  return clean;
}

function knownZone(offset: number): number {
  if (!ZONES.some((z) => z.value === String(offset))) throw new AppError("Выберите пояс из списка", { code: "bad_zone" });
  return offset;
}

function cleanRoom(room: { name: string; seats: number; screen: boolean; video: boolean }) {
  if (!Number.isInteger(room.seats) || room.seats < 1 || room.seats > LIMITS.seats) throw new AppError(`Вместимость от 1 до ${LIMITS.seats} человек`, { code: "bad_seats" });
  return { ...room, name: cleanName(room.name) };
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
    employee(ctx.actor);
    if ((await ctx.db.query("offices").take(LIMITS.offices)).length >= LIMITS.offices) throw new AppError(`Офисов не больше ${LIMITS.offices}`, { code: "too_many" });
    return ctx.db.insert("offices", { name: cleanName(name), offset: knownZone(offset) });
  },
});

export const updateOffice = mutation({
  docs: "Меняет название и пояс офиса. Новый пояс переносит напоминания будущих встреч",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["offices", "bookings"], read: ["rooms"] },
  schedules: { bot: [internal.remind.send] },
  args: { id: v.id("offices"), ...office },
  handler: async (ctx, { id, name, offset }): Promise<void> => {
    employee(ctx.actor);
    const was = await ctx.db.get("offices", id);
    if (!was) throw new AppError("Офис не найден", { code: "not_found", status: 404 });
    await ctx.db.patch("offices", id, { name: cleanName(name), offset: knownZone(offset) });
    if (offset === was.offset) return;
    // Время брони записано по часам офиса: с другим поясом то же «10:00» наступает в другой момент, напоминание переезжает
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", id)).take(LIMITS.rooms);
    const today = todayIn(Math.min(offset, was.offset));
    for (const room of rooms) {
      const soon = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", room._id)).order("desc").take(LIMITS.perDay * 7);
      for (const booking of soon.filter((b) => b.date >= today)) {
        if (booking.reminder) await ctx.schedules.cancel(booking.reminder);
        const at = startsAt(booking.date, booking.start, offset) - REMIND_MS;
        const reminder = at > Date.now() ? await ctx.schedules.create({ name: "Напоминание о встрече", as: "bot", handler: internal.remind.send, args: { id: booking._id }, at }) : undefined;
        await ctx.db.patch("bookings", booking._id, { reminder: reminder ?? null });
      }
    }
  },
});

export const removeOffice = mutation({
  docs: "Удаляет офис без переговорок",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["offices"], read: ["rooms"] },
  args: { id: v.id("offices") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    if (await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", id)).first()) {
      throw new AppError("Сначала удалите переговорки этого офиса", { code: "has_rooms", status: 409 });
    }
    if (await ctx.db.get("offices", id)) await ctx.db.delete("offices", id);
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
    employee(ctx.actor);
    if (!(await ctx.db.get("offices", office))) throw new AppError("Офис не найден", { code: "not_found", status: 404 });
    const rooms = await ctx.db.query("rooms").withIndex("by_office", (q) => q.eq("office", office)).take(LIMITS.rooms);
    if (rooms.length >= LIMITS.rooms) throw new AppError(`В офисе не больше ${LIMITS.rooms} переговорок`, { code: "too_many" });
    return ctx.db.insert("rooms", { office, ...cleanRoom(args) });
  },
});

export const updateRoom = mutation({
  docs: "Меняет название, вместимость и технику переговорки. Уже назначенные встречи остаются",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["rooms"] },
  args: { id: v.id("rooms"), ...room },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("rooms", id))) throw new AppError("Переговорка не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("rooms", id, cleanRoom(args));
  },
});

export const removeRoom = mutation({
  docs: "Удаляет переговорку без будущих броней вместе с прошедшими",
  callers: { ui: true },
  audiences: [officeAdmins],
  db: { write: ["rooms", "bookings", "guests"], read: ["offices"] },
  args: { id: v.id("rooms") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    const room = await ctx.db.get("rooms", id);
    if (!room) return;
    const office = await ctx.db.get("offices", room.office);
    // Брони идут по дате: последняя показывает, есть ли будущие
    const last = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", id)).order("desc").first();
    if (last && office && last.date >= todayIn(office.offset)) {
      throw new AppError("В переговорке есть будущие брони. Отмените их или дождитесь, когда пройдут", { code: "has_bookings", status: 409 });
    }
    const past = await ctx.db.query("bookings").withIndex("by_room", (q) => q.eq("room", id)).take(500);
    for (const booking of past) {
      const guests = await ctx.db.query("guests").withIndex("by_booking", (q) => q.eq("booking", booking._id)).take(LIMITS.guests);
      for (const guest of guests) await ctx.db.delete("guests", guest._id);
      await ctx.db.delete("bookings", booking._id);
    }
    await ctx.db.delete("rooms", id);
  },
});
