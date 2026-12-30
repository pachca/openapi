import { api } from "../_generated/api";
import { CSV_COLUMNS, CSV_SEPARATOR } from "../shared/csv";
import { today } from "../shared/dates";

/** Ячейка CSV: в кавычках, кавычки внутри удвоены, а =, +, - и @ в начале за апострофом, иначе Excel примет текст за формулу. */
const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;

/** Собирает CSV из всех задач и отдаёт его скачать. */
export async function exportTasks() {
  const rowsResult = await pachca.query(api.csv.rows, {});
  if (rowsResult.isErr()) return rowsResult;
  const rows = rowsResult.value;
  const lines = [
    CSV_COLUMNS,
    ...rows.map((t) => [t.number, t.title, t.project, t.status, t.urgent ? "да" : "нет", t.dueOn, t.assignee, t.assigneeId, t.createdOn, t.doneOn]),
  ].map((row) => row.map(cell).join(CSV_SEPARATOR));
  // \uFEFF в начале: так Excel прочитает кириллицу
  const csv = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" });
  return pachca.download(api.csv.createFile, csv, { filename: `Задачи ${today()}.csv` });
}
