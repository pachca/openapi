import { type Result, type AppFailure, err, ok, audience, PachcaError, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, mutation, query, type Ctx } from "../_generated/server";
import { today } from "../shared/dates";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Кто ведёт график: заводит команды, меняет их состав и назначает дежурных. Остальные просят и берут замену. */
export const coordinators = audience({ name: "Координаторы", docs: "Ведут график дежурств: команды, их состав и дежурных" });

const TEAMS = 20;
const MEMBERS = 50;

/** Состоит ли сотрудник в команде. */
export async function isMember(ctx: Ctx<{ db: { read: ["members"] } }>, team: Id<"teams">, userId: string): Promise<boolean> {
  const rows = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", userId)).take(TEAMS).unwrapOr([]);
  return rows.some((row) => row.team === team);
}

function checkName(name: string): Result<string, AppFailure> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) return err({ code: "bad_name", message: "Назовите команду короче 40 символов" });
  return ok(trimmed);
}

export const list = query({
  docs: "Команды дежурств и может ли сотрудник вести график",
  callers: { ui: true },
  db: { read: ["teams"] },
  args: {},
  handler: async (ctx) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const teams = await ctx.db.query("teams").take(TEAMS).unwrapOr([]);
    return ok({
      teams: teams.map((team) => ({ _id: team._id, name: team.name })),
      // Экрану, чтобы показать кнопки координатора. Права всё равно проверяет платформа по `audiences` функций
      coordinator: me.audiences.includes("coordinators"),
    });
  },
});

export const members = query({
  docs: "Состав команды с именами и фото, по алфавиту",
  callers: { ui: true },
  db: { read: ["members", "people"] },
  args: { team: v.id("teams") },
  handler: async (ctx, { team }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const rows = await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS).unwrapOr([]);
    const names = await membersOf(ctx, rows.map((row) => row.userId));
    return ok(rows.map((row) => ({ id: row.userId, ...names.get(row.userId)! })).sort((a, b) => a.name.localeCompare(b.name, "ru")));
  },
});

export const create = mutation({
  docs: "Заводит команду дежурств и запускает напоминания накануне дежурства, если они ещё не идут",
  callers: { ui: true },
  audiences: [coordinators],
  db: { write: ["teams"] },
  args: { name: v.string() },
  handler: async (ctx, { name }): Promise<Result<Id<"teams">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if ((await ctx.db.query("teams").take(TEAMS).unwrapOr([])).length >= TEAMS) return err({ code: "too_many", message: `Команд не больше ${TEAMS}` });
    const checkNameResult = checkName(name);
    if (checkNameResult.isErr()) return err(checkNameResult.error);
    const idResult = await ctx.db.insert("teams", { name: checkNameResult.value });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    return ok(id);
  },
});

export const rename = mutation({
  docs: "Переименовывает команду",
  callers: { ui: true },
  audiences: [coordinators],
  db: { write: ["teams"] },
  args: { id: v.id("teams"), name: v.string() },
  handler: async (ctx, { id, name }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("teams", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Команда не найдена" });
    const checkNameResult = checkName(name);
    if (checkNameResult.isErr()) return err(checkNameResult.error);
    const patchResult = await ctx.db.patch("teams", id, { name: checkNameResult.value });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const found: { id: string; name: string; src?: string; description?: string }[] = [];
    let cursor: string | undefined;
    // До 500 человек: в пространстве больше этого ищут по имени в самом списке
    for (let page = 0; page < 10; page++) {
      const listUsersResult = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
      if (listUsersResult.isErr()) return err(listUsersResult.error);
      const { data, meta } = listUsersResult.value;
      for (const user of data) {
        if (user.bot || user.suspended || user.role === "guest" || user.role === "multi_guest") continue;
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;
        found.push({ id: String(user.id), name, src: user.imageUrl ?? undefined, description: user.title || undefined });
      }
      cursor = meta.paginate.nextPage ?? undefined;
      if (!cursor) break;
    }
    return ok(found.sort((a, b) => a.name.localeCompare(b.name, "ru")));
  },
});

/** Имя нового участника берём из Пачки сразу: он мог ещё ни разу не открыть приложение, а его имя нужно в графике. */
export const addMember = action({
  docs: "Добавляет сотрудника в команду дежурств",
  callers: { ui: true },
  audiences: [coordinators],
  pachca: { bot: ["users:read"] },
  calls: [internal.people.save, internal.teams.insert],
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } });
    if (getUserResult.isErr()) {
      const e = getUserResult.error;
      if (e instanceof PachcaError && e.status === 404) return err({ code: "not_found", status: 404, message: "Сотрудник не найден" });
      return err(e);
    }
    const { data: user } = getUserResult.value;
    if (user.bot || user.suspended) return err({ code: "inactive", message: "Дежурить может только действующий сотрудник" });
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;
    const runMutationResult = await ctx.runMutation(internal.people.save, { userId, name, photo: user.imageUrl ?? undefined });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    const runMutationResult2 = await ctx.runMutation(internal.teams.insert, { team, userId });
    if (runMutationResult2.isErr()) return err(runMutationResult2.error);
    return ok();
  },
});

export const insert = mutation({
  docs: "Записывает сотрудника в состав команды, если его там ещё нет",
  db: { read: ["teams"], write: ["members"] },
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<Result<null, AppFailure>> => {
    if (!(await ctx.db.get("teams", team).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Команда не найдена" });
    if (await isMember(ctx, team, userId)) return err({ code: "member", status: 409, message: "Сотрудник уже в команде" });
    const count = (await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS).unwrapOr([])).length;
    if (count >= MEMBERS) return err({ code: "too_many", message: `В команде не больше ${MEMBERS} человек` });
    const insertResult = await ctx.db.insert("members", { team, userId });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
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
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("teams", id).unwrapOr(null))) return ok();
    const shifts = await ctx.db.query("shifts").withIndex("by_team", (q) => q.eq("team", id)).take(500).unwrapOr([]);
    if (shifts.some((x) => x.to >= today())) {
      return err({ code: "has_shifts", status: 409, message: "У команды есть дежурства впереди. Уберите их из графика, потом удалите команду" });
    }
    for (const shift of shifts) {
      for (const swap of await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", shift._id)).take(50).unwrapOr([])) {
        const deleteResult = await ctx.db.delete("swaps", swap._id);
        if (deleteResult.isErr()) return err(deleteResult.error);
      }
      const deleteResult2 = await ctx.db.delete("shifts", shift._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    for (const call of await ctx.db.query("calls").withIndex("by_team", (q) => q.eq("team", id)).take(500).unwrapOr([])) {
      const deleteResult3 = await ctx.db.delete("calls", call._id);
      if (deleteResult3.isErr()) return err(deleteResult3.error);
    }
    for (const member of await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", id)).take(MEMBERS).unwrapOr([])) {
      const deleteResult4 = await ctx.db.delete("members", member._id);
      if (deleteResult4.isErr()) return err(deleteResult4.error);
    }
    const deleteResult5 = await ctx.db.delete("teams", id);
    if (deleteResult5.isErr()) return err(deleteResult5.error);
    return ok();
  },
});

export const removeMember = mutation({
  docs: "Убирает сотрудника из команды, если у него не осталось будущих дежурств в ней",
  callers: { ui: true },
  audiences: [coordinators],
  db: { read: ["shifts"], write: ["members"] },
  args: { team: v.id("teams"), userId: v.string() },
  handler: async (ctx, { team, userId }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const row = (await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(MEMBERS).unwrapOr([])).find((x) => x.userId === userId);
    if (!row) return ok();
    const now = today();
    const shifts = await ctx.db.query("shifts").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(50).unwrapOr([]);
    if (shifts.some((x) => x.team === team && x.to >= now)) {
      return err({ code: "has_shifts", status: 409, message: "У сотрудника есть дежурства впереди. Передайте их другому, потом уберите его из команды" });
    }
    const deleteResult = await ctx.db.delete("members", row._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});
