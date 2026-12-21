import { day, definePreview, fail, pending } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { MAX_ROWS } from "./shared/csv";
import { PERIODS } from "./shared/summary";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = [
  { id: "2", name: "Константин Александрович Преображенский-Оболенский" },
  { id: "4", name: "Анна Смирнова" },
  { id: "1", name: "Мария Белова" },
  { id: "3", name: "Лев Ковалёв" },
  { id: "5", name: "Тимур Галиев" },
];

/** Этапы как в выгрузке «Задач»: незавершённые серым и синим, завершённые зелёным. */
const stages = [
  { status: "В планах", tone: "gray" as const },
  { status: "В работе", tone: "blue" as const },
  { status: "Готово", tone: "green" as const },
];

let nextUpload = 4;
const uploads = [
  { _id: 3, _creationTime: Date.now() - 3_600_000, name: "Задачи 2026-12-21.csv", rows: 148, last: day(0), ready: true, ownerName: "Мария Белова", canRemove: true },
  { _id: 2, _creationTime: Date.now() - 2 * 86_400_000, name: "Задачи 2026-12-19.csv", rows: 1250, last: null, ready: false, ownerName: "Мария Белова", canRemove: true }, // закрыли окно посреди загрузки
  { _id: 1, _creationTime: Date.now() - 21 * 86_400_000, name: "Выгрузка из другого трекера за ноябрь с очень длинным названием.csv", rows: 96, last: day(-21), ready: true, ownerName: "Анна Смирнова", canRemove: false },
];

/** Сводка: в выходные почти ничего, к последнему дню завершают больше, заводят ровнее. Исполнитель с длинным именем первым. */
function summary(period: string, last: string) {
  const { days, step } = PERIODS[period]!;
  const points = Array.from({ length: Math.ceil(days / step) }, (_, i) => ({
    day: day(i * step - days + 1),
    created: step === 1 ? [2, 1, 5, 4, 6, 5, 7][i % 7]! : 24 + ((i * 5) % 9),
    done: step === 1 ? [1, 0, 3, 5, 4, 6, 8][i % 7]! : 18 + ((i * 7) % 11),
    doneBefore: step === 1 ? [0, 1, 2, 4, 5, 4, 6][i % 7]! : 15 + ((i * 5) % 9),
  }));
  const done = points.reduce((sum, p) => sum + p.done, 0);
  const created = points.reduce((sum, p) => sum + p.created, 0);
  const shares = [0.3, 0.25, 0.2, 0.15, 0.1];
  return {
    last,
    projects: ["Дизайн", "Маркетинг", "Продукт", "Разработка"],
    total: 48 + created,
    created,
    stages: stages.map((s, i) => ({ ...s, count: [6, 5, 37 + created][i]! })),
    done: { value: done, change: 22 },
    cycle: { value: 2.4, change: -12 },
    days: points,
    // Доля каждого по дням: у первого больше всех, к концу периода растёт
    activity: people.flatMap((p, n) => points.map((point, i) => ({ name: p.name, photo: undefined, day: point.day, count: Math.max(0, Math.round(point.done * shares[n]! + ((i + n) % 3 === 0 ? 1 : 0) - (n > 2 && i % 2 ? 1 : 0))) }))),
    overdue: 3,
    open: 11,
    people: people.map((p, n) => ({ name: p.name, photo: undefined, counts: [[1, 2, 2, 0, 1][n]!, [2, 1, 1, 2, 0][n]!, n < 4 ? Math.round(done * shares[n]!) : done - Math.round(done * 0.9)] })),
  };
}

export default definePreview(api, {
  actor: { id: "1", role: "user" },
  data: {
    uploads: {
      list: () => uploads,
      start: ({ name, rows }) => {
        if (rows > MAX_ROWS) return fail("bad_rows", `В файле должно быть от 1 до ${MAX_ROWS} задач`);
        uploads.unshift({ _id: nextUpload, _creationTime: Date.now(), name, rows, last: null, ready: false, ownerName: "Мария Белова", canRemove: true });
        return nextUpload++;
      },
      add: () => {},
      finish: ({ upload }) => {
        Object.assign(uploads.find((u) => u._id === upload)!, { ready: true, last: day(0) });
      },
      remove: ({ upload }) => {
        uploads.splice(uploads.findIndex((u) => u._id === upload), 1);
      },
    },
    summary: {
      get: ({ upload, period }) => {
        const found = uploads.find((u) => u._id === upload);
        if (!found?.ready) return fail("not_found", "Файл удалили или его ещё импортируют", 404);
        return summary(period, found.last!);
      },
    },
  },
  shots: [
    { path: "/summary", name: "summary" },
    { path: "/summary", name: "summary-quarter", click: ["Период", "За квартал"] },
    { path: "/summary", name: "summary-files", click: ["Файл"] }, // выбор файла: имя и день, по который данные
    { path: "/summary", name: "summary-loading", data: { summary: { get: pending } } },
    { path: "/summary", name: "summary-empty", data: { uploads: { list: [] } } }, // ничего не загружено: что выгрузить и откуда
    {
      path: "/summary",
      name: "summary-zero",
      data: {
        summary: {
          get: {
            last: day(0),
            projects: [],
            total: 0,
            created: 0,
            stages: stages.map((s) => ({ ...s, count: 0 })),
            done: { value: 0, change: null },
            cycle: { value: null, change: null },
            days: Array.from({ length: 7 }, (_, i) => ({ day: day(i - 6), created: 0, done: 0, doneBefore: 0 })),
            activity: [],
            overdue: 0,
            open: 0,
            people: [],
          },
        },
      },
    },
    { path: "/files", name: "files" },
    { path: "/files", name: "files-menu", click: ["Действия с файлом"] },
    { path: "/files", name: "files-empty", data: { uploads: { list: [] } } },
    { path: "/summary", name: "upload", click: ["Импорт"] },
    { path: "/summary", name: "upload-columns", click: ["Импорт", "Какие нужны столбцы"] },
  ],
});
