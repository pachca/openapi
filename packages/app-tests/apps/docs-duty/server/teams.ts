import { AppError, audience, PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, mutation, query, type Ctx } from "../_generated/server";
import { today } from "../shared/dates";
import { employee } from "./lib/access";
import { membersOf } from "./people";
import { keepReminding } from "./remind";

/** Кто ведёт график: заводит команды, меняет их состав и назначает дежурных. Остальные просят и берут замену. */
export const coordinators = audience({ name: "Координаторы", docs: "Ведут график дежурств: команды, их состав и дежурных" });

const TEAMS = 20;
const MEMBERS = 50;

/** Состоит ли сотрудник в команде. */
export async function isMember(ctx: Ctx<{ db: { read: ["members"] } }>, team: Id<"teams">, userId: string): Promise<boolean> {
  const rows = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", userId)).take(TEAMS);
  return rows.some((row) => row.team === team);
}

function checkName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) throw new AppError("Назовите команду короче 40 символов", { code: "bad_name" });
  return trimmed;
}

export const list = query({
  docs: "Команды дежурств и может ли сотрудник вести график",
  callers: { ui: true },
  db: { read: ["teams"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const teams = await ctx.db.query("teams").take(TEAMS);
    return {
      teams: teams.map((team) => ({ _id: team._id, name: team.name })),
      // Экрану, чтобы показать кнопки координатора. Права всё равно проверяет платформа по `audiences` функций
      coordinator: me.audiences.includes("coordinators"),
    };
  },
});

export const members = query({
  docs: "Состав команды с именами и фото, по алфавиту",
  callers: { ui: true },
  db: { read: ["members", "people"] },
  args: { team: v.id("teams") },
  handler: async (ctx, { team }) => {
    employee(ctx.actor);
    const rows = await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS);
    const names = await membersOf(ctx, rows.map((row) => row.userId));
    return rows.map((row) => ({ id: row.userId, ...names.get(row.userId)! })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

export const create = mutation({
  docs: "Заводит команду дежурств и запускает напоминания накануне дежурства, если они ещё не идут",
  callers: { ui: true },
  audiences: [coordinators],
  db: { read: ["_scheduled"], write: ["teams", "reminders"] },
  calls: ["remind.tick"],
  args: { name: v.string() },
  handler: async (ctx, { name }): Promise<Id<"teams">> => {
    employee(ctx.actor);
    if ((await ctx.db.query("teams").take(TEAMS)).length >= TEAMS) throw new AppError(`Команд не больше ${TEAMS}`, { code: "too_many" });
    const id = await ctx.db.insert("teams", { name: checkName(name) });
    await keepReminding(ctx);
    return id;
  },
});

export const rename = mutation({
  docs: "Переименовывает команду",
  callers: { ui: true },
  audiences: [coordinators],
  db: { write: ["teams"] },
  args: { id: v.id("teams"), name: v.string() },
  handler: async (ctx, { id, name }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("teams", id))) throw new AppError("Команда не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("teams", id, { name: checkName(name) });
  },
});

/** Из кого набирают команду: действующие сотрудники пространства, не боты и не гости. */
export const colleagues = action({
  docs: "Сотрудники пространства, из которых выбирают состав команды",
  callers: { ui: true },
  audiences: [coordinators],
  pachca: { bot: ["users:read"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const found: { id: string; name: string; src?: string; description?: string }[] = [];
    let cursor: string | undefined;
    // До 500 человек: в пространстве больше этого ищут по имени в самом списке
    for (let page = 0; page < 10; page++) {
      const { data, meta } = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
      for (const user of data) {
        if (user.bot || user.suspended || user.role === "guest" || user.role === "multi_guest") continue;
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;
        found.push({ id: String(user.id), name, src: user.imageUrl ?? undefined, description: user.title || undefined });
      }
      cursor = meta.paginate.nextPage ?? undefined;
      if (!cursor) break;
    }
    return found.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

/** Имя нового участника берём из Пачки сразу: он мог ещё ни разу не открыть приложение, а его имя нужно в графике. */
export const addMember = action({
  docs: "Добавляет сотрудника в команду дежурств",
  callers: { ui: true },
  audiences: [coordinators],
  pachca: { bot: ["users:read"] },
  calls: ["people.save", "teams.insert"],
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<void> => {
    employee(ctx.actor);
    let user;
    try {
      ({ data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } }));
    } catch (e) {
      if (e instanceof PachcaError && e.status === 404) throw new AppError("Сотрудник не найден", { code: "not_found", status: 404 });
      throw e;
    }
    if (user.bot || user.suspended) throw new AppError("Дежурить может только действующий сотрудник", { code: "inactive" });
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;
    await ctx.runMutation(internal.people.save, { userId, name, photo: user.imageUrl ?? undefined });
    await ctx.runMutation(internal.teams.insert, { team, userId });
  },
});

export const insert = internalMutation({
  docs: "Записывает сотрудника в состав команды, если его там ещё нет",
  db: { read: ["teams"], write: ["members"] },
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<void> => {
    if (!(await ctx.db.get("teams", team))) throw new AppError("Команда не найдена", { code: "not_found", status: 404 });
    if (await isMember(ctx, team, userId)) throw new AppError("Сотрудник уже в команде", { code: "member", status: 409 });
    const count = (await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS)).length;
    if (count >= MEMBERS) throw new AppError(`В команде не больше ${MEMBERS} человек`, { code: "too_many" });
    await ctx.db.insert("members", { team, userId });
  },
});

/**
 * Удаляет команду, если дежурств впереди у неё нет. Прошедшие дежурства, их замены, вызовы и состав уходят вместе с ней: на
 * команду они ссылаются, и пока они есть, удалить её нельзя. Команд и записей у примера немного, всё помещается в одну мутацию.
 */
export const remove = mutation({
  docs: "Удаляет команду вместе с прошедшими дежурствами, заменами, вызовами и составом, если дежурств впереди нет",
  callers: { ui: true },
  audiences: [coordinators],
  db: { write: ["teams", "members", "shifts", "swaps", "calls"] },
  args: { id: v.id("teams") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("teams", id))) return;
    const shifts = await ctx.db.query("shifts").withIndex("by_team", (q) => q.eq("team", id)).take(500);
    if (shifts.some((x) => x.to >= today())) {
      throw new AppError("У команды есть дежурства впереди. Уберите их из графика, потом удалите команду", { code: "has_shifts", status: 409 });
    }
    for (const shift of shifts) {
      for (const swap of await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", shift._id)).take(50)) await ctx.db.delete("swaps", swap._id);
      await ctx.db.delete("shifts", shift._id);
    }
    for (const call of await ctx.db.query("calls").withIndex("by_team", (q) => q.eq("team", id)).take(500)) await ctx.db.delete("calls", call._id);
    for (const member of await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", id)).take(MEMBERS)) await ctx.db.delete("members", member._id);
    await ctx.db.delete("teams", id);
  },
});

export const removeMember = mutation({
  docs: "Убирает сотрудника из команды, если у него не осталось будущих дежурств в ней",
  callers: { ui: true },
  audiences: [coordinators],
  db: { read: ["shifts"], write: ["members"] },
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<void> => {
    employee(ctx.actor);
    const row = (await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS)).find((x) => x.userId === userId);
    if (!row) return;
    const now = today();
    const shifts = await ctx.db.query("shifts").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(50);
    if (shifts.some((x) => x.team === team && x.to >= now)) {
      throw new AppError("У сотрудника есть дежурства впереди. Передайте их другому, потом уберите его из команды", { code: "has_shifts", status: 409 });
    }
    await ctx.db.delete("members", row._id);
  },
});
