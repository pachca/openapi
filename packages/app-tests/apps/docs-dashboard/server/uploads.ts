import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import { isDate } from "../shared/dates";
import { LIMITS, MAX_ROWS, PORTION } from "../shared/csv";
import { employee, isAdmin } from "./lib/access";

/** Загрузки новые сверху. Свою недогруженную автор видит, чтобы удалить, остальные видят только готовые. */
export const list = query({
  docs: "Импортированные файлы: имя, сколько задач, по какой день данные, кто импортировал",
  callers: { ui: true },
  db: { read: ["uploads", "people"] },
  args: {},
  handler: async (ctx) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const uploads = (await ctx.db.query("uploads").order("desc").take(100).unwrapOr([])).filter((u) => !u.removing && (u.ready || u.owner === me.id));
    return ok(await Promise.all(
      uploads.map(async (u) => {
        const owner = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", u.owner)).first().unwrapOr(null);
        return { _id: u._id, _creationTime: u._creationTime, name: u.name, rows: u.rows, last: u.last ?? null, ready: u.ready ?? false, ownerName: owner?.name ?? "Сотрудник", canRemove: u.owner === me.id || isAdmin(me) };
      })
    ));
  },
});

type Write = Ctx<{ db: { write: ["uploads"] } }>;

/** Своя загрузка, которая ещё идёт: в чужую и в законченную строки не добавить. */
async function mine(ctx: Write, id: Parameters<Write["db"]["get"]>[1], userId: string) {
  const upload = await ctx.db.get("uploads", id).unwrapOr(null);
  if (!upload || upload.removing) return err({ code: "not_found", status: 404, message: "Файл уже удалили" });
  if (upload.owner !== userId) return err({ code: "forbidden", status: 403, message: "Этот файл импортирует другой сотрудник" });
  if (upload.ready) return err({ code: "done", status: 409, message: "Файл уже импортирован" });
  return ok(upload);
}

/** Первый шаг: файл разобран на экране, здесь заводится его запись. Строки придут следующими вызовами `add`. */
export const start = mutation({
  docs: "Начинает импорт файла: запоминает имя и сколько в нём задач",
  callers: { ui: true },
  db: { write: ["uploads"] },
  args: { name: v.string(), rows: v.number() },
  handler: async (ctx, { name, rows }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) return err({ code: "bad_rows", message: `В файле должно быть от 1 до ${MAX_ROWS} задач` });
    return ctx.db.insert("uploads", { name: name.trim().slice(0, LIMITS.name) || "Без имени", owner: me.id, rows, saved: 0 });
  },
});

const row = v.object({
  title: v.string(),
  status: v.string(),
  createdOn: v.string(),
  doneOn: v.optional(v.string()),
  project: v.optional(v.string()),
  person: v.optional(v.string()),
  personId: v.optional(v.string()),
  dueOn: v.optional(v.string()),
  urgent: v.boolean(),
});

/** Порция строк. Мутация идёт не дольше двух секунд, поэтому большой файл записывается по двести строк за вызов. */
export const add = mutation({
  docs: "Записывает порцию задач из импортируемого файла",
  callers: { ui: true },
  db: { write: ["uploads", "rows"] },
  args: { upload: v.id("uploads"), rows: v.array(row) },
  handler: async (ctx, { upload: id, rows }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const uploadResult = await mine(ctx, id, me.id);
    if (uploadResult.isErr()) return err(uploadResult.error);
    const upload = uploadResult.value;
    if (rows.length > PORTION || upload.saved + rows.length > upload.rows) return err({ code: "bad_rows", message: "Строк больше, чем в файле" });
    let last = upload.last ?? "";
    for (const r of rows) {
      // Экран уже проверил файл, но вызвать функцию можно и в обход него
      if (!r.title.trim() || r.title.length > LIMITS.title || !r.status.trim() || r.status.length > LIMITS.text) return err({ code: "bad_row", message: "Пустое или слишком длинное название или статус" });
      for (const text of [r.project, r.person, r.personId]) if (text && text.length > LIMITS.text) return err({ code: "bad_row", message: "Слишком длинное значение" });
      const dates = [r.createdOn, r.doneOn, r.dueOn].filter((d) => d !== undefined);
      if (!dates.every(isDate)) return err({ code: "bad_date", message: "Дата не похожа на ГГГГ-ММ-ДД" });
      const insertResult = await ctx.db.insert("rows", { ...r, upload: id });
      if (insertResult.isErr()) return err(insertResult.error);
      // Срок в будущем днём данных не считается: выгрузку сделали раньше
      for (const date of [r.createdOn, r.doneOn]) if (date && date > last) last = date;
    }
    const patchResult = await ctx.db.patch("uploads", id, { saved: upload.saved + rows.length, last: last || undefined });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Последний шаг: файл виден в сводке. Заодно обновляются имена и фото сотрудников, чтобы у исполнителей были аватары. */
export const finish = mutation({
  docs: "Заканчивает импорт: файл появляется в сводке, имена и фото сотрудников обновляются из Пачки",
  callers: { ui: true },
  db: { write: ["uploads"] },
  schedules: { bot: [internal.team.sync] },
  args: { upload: v.id("uploads") },
  handler: async (ctx, { upload: id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const uploadResult = await mine(ctx, id, me.id);
    if (uploadResult.isErr()) return err(uploadResult.error);
    const upload = uploadResult.value;
    if (upload.saved !== upload.rows) return err({ code: "incomplete", message: "Записаны не все задачи файла" });
    const patchResult = await ctx.db.patch("uploads", id, { ready: true });
    if (patchResult.isErr()) return err(patchResult.error);
    const createResult = await ctx.schedules.create({ name: "Обновить список сотрудников", as: "bot", handler: internal.team.sync, args: {}, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

/** Удаляет автор файла или администратор. Строк бывает тысячи, поэтому они уходят порциями в фоне, а файл из списка сразу. */
export const remove = mutation({
  docs: "Удаляет импортированный файл и его задачи",
  callers: { ui: true },
  db: { write: ["uploads"] },
  schedules: { bot: [internal.uploads.purge] },
  args: { upload: v.id("uploads") },
  handler: async (ctx, { upload: id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const upload = await ctx.db.get("uploads", id).unwrapOr(null);
    if (!upload || upload.removing) return ok();
    if (upload.owner !== me.id && !isAdmin(me)) return err({ code: "forbidden", status: 403, message: "Удалить файл может тот, кто его импортировал, или администратор" });
    const patchResult = await ctx.db.patch("uploads", id, { removing: true });
    if (patchResult.isErr()) return err(patchResult.error);
    const createResult = await ctx.schedules.create({ name: "Удалить файл", as: "bot", handler: internal.uploads.purge, args: { upload: id }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

/** Строки удаляемого файла уходят порциями: пока они есть, шаг повторяется, а последним удаляется сам файл. */
export const purge = job({
  docs: "Удаляет задачи удаляемого файла и сам файл",
  type: "mutation",
  args: { upload: v.id("uploads") },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("portion", args),
  steps: {
    portion: {
      docs: "Удаляет порцию задач, а после последней сам файл",
      type: "mutation",
      db: { write: ["uploads", "rows"] },
      args: { upload: v.id("uploads") },
      handler: async (ctx, { upload }) => {
        const rows = await ctx.db.query("rows").withIndex("by_upload", (q) => q.eq("upload", upload)).take(PORTION).unwrapOr([]);
        for (const r of rows) {
          const deleteResult = await ctx.db.delete("rows", r._id);
          if (deleteResult.isErr()) return err(deleteResult.error);
        }
        if (rows.length === PORTION) return ctx.job.next("portion", { upload });
        if (await ctx.db.get("uploads", upload).unwrapOr(null)) {
          const deleteResult2 = await ctx.db.delete("uploads", upload);
          if (deleteResult2.isErr()) return err(deleteResult2.error);
        }
        return ok(null);
      },
    },
  },
});
