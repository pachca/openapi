import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { Button, FileInput, Progress, Stack } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { isDate } from "../shared/dates";

const PORTION = 100;

export function ImportTasks({ project }: { project: Id<"projects"> }) {
  const importRows = useMutation(api.tasks.importRows);
  const [rows, setRows] = useState<{ text: string; due?: string }[]>([]);
  const [done, setDone] = useState(0);
  const [problem, setProblem] = useState("");

  const read = async (file: File) => {
    const lines = (await file.text()).split(/\r?\n/).filter((line) => line.trim());
    const parsed = lines.map((line) => line.split("\t")).map(([text = "", due]) => ({ text: text.trim(), due: due?.trim() || undefined }));
    const bad = parsed.findIndex((row) => !row.text || (row.due && !isDate(row.due)));
    setRows(bad < 0 ? parsed : []); // файл с ошибкой не отправляем и наполовину
    setDone(0);
    setProblem(bad < 0 ? "" : `Исправьте строку: ${lines[bad]}`);
  };

  // Отказ покажет кнопка. Принятые порции остаются, и следующее нажатие продолжит с места остановки
  const run = async () => {
    for (let i = done; i < rows.length; i += PORTION) {
      const savedResult = await importRows({ project, rows: rows.slice(i, i + PORTION) });
      if (savedResult.isErr()) return savedResult;
      const saved = savedResult.value;
      setDone(i + saved); // порция записана целиком, с этого места можно продолжить
    }
  };

  return (
    <Stack>
      <FileInput label="Файл с задачами" hint="Текст и срок через табуляцию" accept=".tsv,.txt" error={problem} onFile={read} />
      {rows.length > 0 && <Progress ariaLabel="Загружено" value={done} max={rows.length} />}
      <Button variant="primary" disabled={done >= rows.length} onClick={run}>
        Загрузить
      </Button>
    </Stack>
  );
}
