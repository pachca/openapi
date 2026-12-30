import { err, ok, v, type Doc } from "@pachca/app-sdk/server";
import { query } from "../_generated/server";
import { addDays } from "../shared/dates";
import { MAX_ROWS } from "../shared/csv";
import { PERIODS } from "../shared/summary";
import type schema from "../schema";
import { employee } from "./lib/access";

type Row = Doc<typeof schema, "rows">;

/** Сколько дней между двумя датами ГГГГ-ММ-ДД. */
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Насколько изменилось число к прошлому периоду, в процентах. В прошлом ноль: сравнить не с чем. */
const change = (now: number, before: number): number | null => (before ? Math.round(((now - before) / before) * 100) : null);

/** Цвета этапов: незавершённые по порядку, завершённые зелёные. */
const OPEN_TONES = ["gray", "blue", "yellow", "purple", "red"] as const;

/**
 * Сводка по импортированному файлу: сколько задач и на каких этапах, сколько завели и завершили за неделю, месяц или квартал и как
 * это к прошлому периоду, сколько просрочено и как задачи распределены между исполнителями. Периоды идут до последнего дня в
 * данных: файл выгружен раньше, чем его смотрят. Отдаёт готовые числа, а не задачи.
 */
export const get = query({
  docs: "Сводка по импортированному файлу: этапы, заведённые и завершённые по дням с прошлым периодом, просроченные, исполнители и кто когда завершал",
  callers: { ui: true },
  db: { read: ["uploads", "rows", "people"] },
  args: { upload: v.id("uploads"), period: v.string(), project: v.optional(v.string()) },
  handler: async (ctx, { upload: id, period, project }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const upload = await ctx.db.get("uploads", id).unwrapOr(null);
    if (!upload?.ready || upload.removing || !upload.last) return err({ code: "not_found", status: 404, message: "Файл удалили или его ещё импортируют" });
    const length = PERIODS[period];
    if (!length) return err({ code: "bad_period", message: "Такого периода нет" });

    const file = await ctx.db.query("rows").withIndex("by_upload", (q) => q.eq("upload", id)).take(MAX_ROWS).unwrapOr([]);
    const projects = [...new Set(file.flatMap((r) => (r.project ? [r.project] : [])))].sort((a, b) => a.localeCompare(b, "ru"));
    const all = project ? file.filter((r) => r.project === project) : file;
    const day = upload.last;
    const from = addDays(day, 1 - length.days);
    const before = addDays(from, -length.days); // начало прошлого периода

    // Этапы: сначала те, где задачи ещё не завершены, по названию, в конце этапы завершённых
    const statuses = [...new Set(file.map((r) => r.status))];
    const doneShare = (status: string) => file.filter((r) => r.status === status && r.doneOn).length / file.filter((r) => r.status === status).length;
    statuses.sort((a, b) => doneShare(a) - doneShare(b) || a.localeCompare(b, "ru"));
    let open = 0;
    const stages = statuses.map((status) => ({
      status,
      count: all.filter((r) => r.status === status).length,
      tone: doneShare(status) > 0.5 ? ("green" as const) : OPEN_TONES[open++ % OPEN_TONES.length]!,
    }));

    const waiting = all.filter((r) => !r.doneOn);
    const finished = all.filter((r) => r.doneOn && r.doneOn >= before && r.doneOn <= day);
    const done = finished.filter((r) => r.doneOn! >= from);
    const created = all.filter((r) => r.createdOn >= from && r.createdOn <= day);

    // Точка графика: день, а у квартала неделя. Сколько завели и сколько завершили
    const days = Array.from({ length: Math.ceil(length.days / length.step) }, (_, i) => {
      const start = addDays(from, i * length.step);
      const end = addDays(start, length.step);
      const within = (date: string) => date >= start && date < end;
      // Та же точка прошлого периода: с ней сравнивают завершённые
      const was = (date: string) => date >= addDays(start, -length.days) && date < addDays(end, -length.days);
      return { day: start, created: created.filter((r) => within(r.createdOn)).length, done: done.filter((r) => within(r.doneOn!)).length, doneBefore: finished.filter((r) => was(r.doneOn!)).length };
    });

    // Время выполнения: сколько дней прошло от появления задачи до завершения, в среднем
    const took = (rows: Row[]) => (rows.length ? Math.round((rows.reduce((sum, r) => sum + daysBetween(r.createdOn, r.doneOn!), 0) / rows.length) * 10) / 10 : null);
    const cycle = took(done);
    const cycleBefore = took(finished.filter((r) => r.doneOn! < from));

    // У исполнителя по этапам: незавершённые сейчас, завершённые за период. Исполнитель это id из Пачки, а без него имя
    const byPerson = new Map<string, { name: string; personId?: string; counts: number[] }>();
    for (const r of [...waiting, ...done]) {
      if (!r.person && !r.personId) continue;
      const key = r.personId || r.person!;
      const person = byPerson.get(key) ?? { name: r.person || "Сотрудник", personId: r.personId, counts: statuses.map(() => 0) };
      person.counts[statuses.indexOf(r.status)]! += 1;
      byPerson.set(key, person);
    }
    // Фото по id: имена и фото сотрудников приложение берёт из Пачки после загрузки файла
    const photos = new Map<string, string | undefined>();
    for (const { personId } of byPerson.values()) {
      if (personId) photos.set(personId, (await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", personId)).first().unwrapOr(null))?.photo);
    }
    const people = [...byPerson.values()]
      .map((p) => ({ name: p.name, photo: p.personId ? photos.get(p.personId) : undefined, counts: p.counts }))
      .sort((a, b) => b.counts.reduce((s, n) => s + n, 0) - a.counts.reduce((s, n) => s + n, 0) || a.name.localeCompare(b.name, "ru"));

    // Кто когда завершал: клетка на исполнителя и точку графика, шесть больше всех завершивших
    const doneBy = (key: string) => done.filter((r) => (r.personId || r.person) === key);
    const busiest = [...byPerson.keys()].map((key) => ({ key, count: doneBy(key).length })).filter((p) => p.count > 0).sort((a, b) => b.count - a.count).slice(0, 6);
    const activity = busiest.flatMap(({ key }) => {
      const person = byPerson.get(key)!;
      return days.map((point) => {
        const end = addDays(point.day, length.step);
        return { name: person.name, photo: person.personId ? photos.get(person.personId) : undefined, day: point.day, count: doneBy(key).filter((r) => r.doneOn! >= point.day && r.doneOn! < end).length };
      });
    });

    return ok({
      last: day,
      projects,
      total: all.length,
      created: created.length,
      stages,
      done: { value: done.length, change: change(done.length, finished.length - done.length) },
      cycle: { value: cycle, change: cycle === null || cycleBefore === null ? null : change(cycle, cycleBefore) },
      days,
      activity,
      overdue: waiting.filter((r) => r.dueOn !== undefined && r.dueOn < day).length,
      open: waiting.length,
      people,
    });
  },
});
