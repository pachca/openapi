import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { isDate } from "../shared/dates";
import { errorText } from "./errors";

const PORTION = 100;

export function ImportTasks({ project }: { project: Id<"projects"> }) {
  const importRows = useMutation(api.tasks.importRows);
  const [rows, setRows] = useState<{ text: string; due?: string }[]>([]);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const read = async (file: File) => {
    const lines = (await file.text()).split(/\r?\n/).filter((line) => line.trim());
    const parsed = lines.map((line) => line.split("\t")).map(([text = "", due]) => ({ text: text.trim(), due: due?.trim() || undefined }));
    const bad = parsed.findIndex((row) => !row.text || (row.due && !isDate(row.due)));
    setRows(bad < 0 ? parsed : []); // файл с ошибкой не отправляем и наполовину
    setDone(0);
    setError(bad < 0 ? "" : `Исправьте строку: ${lines[bad]}`);
  };

  const run = async () => {
    setError("");
    setBusy(true);
    try {
      for (let i = done; i < rows.length; i += PORTION) {
        const saved = await importRows({ project, rows: rows.slice(i, i + PORTION) });
        setDone(i + saved); // порция записана целиком, с этого места можно продолжить
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input type="file" accept=".tsv,.txt" disabled={busy} onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      <button disabled={busy || done >= rows.length} onClick={run}>Загрузить</button>
      <p>Загружено {done} из {rows.length}</p>
      {error && <p>{error}</p>}
    </>
  );
}
