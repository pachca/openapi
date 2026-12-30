import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import { Collapsible, Facts, FileInput, FormDialog, Progress, Stack, Text, plural } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { CSV_COLUMNS, PORTION, parseCsv, shown, type Row } from "../shared/csv";

const columns = Object.values(CSV_COLUMNS).map((c) => ({ label: c.required ? `${c.name}, обязательный` : c.name, value: c.about }));

/** Окно импорта: файл разбирается сразу, как его выбрали, а в базу уходит порциями по кнопке. */
export function UploadDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const start = useMutation(api.uploads.start);
  const add = useMutation(api.uploads.add);
  const finish = useMutation(api.uploads.finish);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number>();

  const pick = async (files: File[]) => {
    const chosen = files.at(-1);
    setFile(chosen);
    setRows([]);
    setError("");
    if (!chosen) return;
    const parsed = parseCsv(await chosen.text());
    if ("error" in parsed) setError(parsed.error);
    else setRows(parsed.rows);
  };

  // Отказ покажет окно строкой над кнопкой. Файл, импортированный не до конца, останется в «Файлах», его можно удалить и загрузить снова
  const upload = async () => {
    const idResult = await start({ name: file!.name, rows: rows.length });
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    for (let i = 0; i < rows.length; i += PORTION) {
      const addResult = await add({ upload: id, rows: rows.slice(i, i + PORTION) });
      if (addResult.isErr()) return addResult;
      setSaved(Math.min(i + PORTION, rows.length));
    }
    const finishResult = await finish({ upload: id });
    if (finishResult.isErr()) return finishResult;
    await navigate({ to: "/summary", search: { file: id } });
  };

  const dates = rows.flatMap((r) => [r.createdOn, ...(r.doneOn ? [r.doneOn] : [])]).sort();
  return (
    <FormDialog title="Импорт задач" submit="Импортировать" onSubmit={upload} onClose={onClose} disabled={!rows.length}>
      <Stack>
        <FileInput label="Файл CSV" hideLabel hint="Экспорт из «Задач» или таблица с такими же столбцами" accept=".csv" value={file ? [file] : []} onChange={pick} error={error} />
        {rows.length > 0 &&
          (saved === undefined ? (
            <Text tone="muted">
              {plural(rows.length, "задача", "задачи", "задач")}, с {shown(dates[0]!)} по {shown(dates.at(-1)!)}
            </Text>
          ) : (
            <Progress label="Импортировано" value={saved} max={rows.length} />
          ))}
        <Collapsible title="Какие нужны столбцы">
          <Facts items={columns} />
        </Collapsible>
      </Stack>
    </FormDialog>
  );
}
