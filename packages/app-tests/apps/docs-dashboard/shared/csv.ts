import { isDate } from "./dates";

/**
 * Файл, из которого считается сводка: CSV, первая строка с названиями столбцов. Такой выгружает пример «Задачи»
 * (`--from tasks`), а подойдёт и таблица из другого трекера: столбцы находятся по названию, порядок и лишние не мешают.
 */
export const CSV_COLUMNS = {
  title: { name: "Задача", required: true, about: "Название" },
  status: { name: "Статус", required: true, about: "Колонка доски. Задача с датой завершения считается завершённой" },
  createdOn: { name: "Создана", required: true, about: "Когда завели, ГГГГ-ММ-ДД" },
  doneOn: { name: "Завершена", required: false, about: "Когда завершили, ГГГГ-ММ-ДД" },
  project: { name: "Проект", required: false, about: "По нему отбирают в сводке" },
  person: { name: "Исполнитель", required: false, about: "Имя" },
  personId: { name: "ID исполнителя", required: false, about: "Номер сотрудника в Пачке: по нему видно фото" },
  dueOn: { name: "Срок", required: false, about: "ГГГГ-ММ-ДД: по нему считаются просроченные" },
  urgent: { name: "Срочная", required: false, about: "«да» или «нет»" },
} as const;

export type Row = { title: string; status: string; createdOn: string; doneOn?: string; project?: string; person?: string; personId?: string; dueOn?: string; urgent: boolean };

/** Сколько задач берёт один файл и сколько строк уходит в базу за раз. */
export const MAX_ROWS = 5000;
export const PORTION = 200;

export const LIMITS = { name: 120, title: 200, text: 120 };

/** Ячейки строки CSV. Разделитель точка с запятой или запятая, ячейка в кавычках может содержать их и перевод строки. */
function cells(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) row.push(cell), (cell = "");
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += char;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Разбирает файл. Первая ошибка останавливает разбор: файл с ошибкой не загружается и наполовину. */
export function parseCsv(source: string): { rows: Row[] } | { error: string } {
  const text = source.replace(/^\uFEFF/, "");
  const head = text.slice(0, text.search(/\r?\n|$/));
  const table = cells(text, head.split(";").length >= head.split(",").length ? ";" : ",");
  const header = (table.shift() ?? []).map((name) => name.trim().toLowerCase());
  const at = Object.fromEntries(Object.entries(CSV_COLUMNS).map(([key, column]) => [key, header.indexOf(column.name.toLowerCase())])) as Record<keyof typeof CSV_COLUMNS, number>;
  const missing = Object.entries(CSV_COLUMNS).filter(([key, column]) => column.required && at[key as keyof typeof CSV_COLUMNS] < 0);
  if (missing.length) return { error: `В первой строке нет ${missing.length === 1 ? "столбца" : "столбцов"} ${missing.map(([, c]) => `«${c.name}»`).join(", ")}` };
  if (!table.length) return { error: "В файле нет задач, только названия столбцов" };
  if (table.length > MAX_ROWS) return { error: `В файле ${table.length} задач, а сводка берёт до ${MAX_ROWS}` };

  const rows: Row[] = [];
  for (const [i, line] of table.entries()) {
    const get = (key: keyof typeof CSV_COLUMNS) => (at[key] < 0 ? "" : (line[at[key]] ?? "").trim().replace(/^'(?=[=+\-@])/, ""));
    const problem = (text: string) => ({ error: `Строка ${i + 2}: ${text}` });
    const row: Row = { title: get("title").slice(0, LIMITS.title), status: get("status").slice(0, LIMITS.text), createdOn: get("createdOn"), urgent: get("urgent").toLowerCase() === "да" };
    if (!row.title) return problem("нет названия задачи");
    if (!row.status) return problem("нет статуса");
    if (!isDate(row.createdOn)) return problem("дата в «Создана» не похожа на ГГГГ-ММ-ДД");
    for (const key of ["doneOn", "dueOn"] as const) {
      const date = get(key);
      if (date && !isDate(date)) return problem(`дата в «${CSV_COLUMNS[key].name}» не похожа на ГГГГ-ММ-ДД`);
      if (date) row[key] = date;
    }
    for (const key of ["project", "person", "personId"] as const) if (get(key)) row[key] = get(key).slice(0, LIMITS.text);
    rows.push(row);
  }
  return { rows };
}

/** Для людей: 21.12.2026. */
export const shown = (date: string): string => date.split("-").reverse().join(".");
