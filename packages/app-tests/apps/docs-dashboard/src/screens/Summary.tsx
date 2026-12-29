import { useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, BarChart, Button, Card, Empty, Grid, Heatmap, LineChart, Select, Stat, Toolbar, plural } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import type { Id } from "@pachca/app-sdk";
import { shown } from "../../shared/csv";
import { PERIODS } from "../../shared/summary";
import { useUpload } from "../router";

const periods = Object.entries(PERIODS).map(([value, { name }]) => ({ value, label: name }));
const days = (value: number) => `${value.toLocaleString("ru-RU")} ${value % 1 === 0 && value % 10 === 1 && value % 100 !== 11 ? "день" : "дня"}`;

/** Сводка по загруженному файлу: мини-показатели сверху, ниже ход по дням, нагрузка по исполнителям и кто когда завершал. */
export function SummaryScreen() {
  const uploadsResult = useQuery(api.uploads.list);
  const uploads = uploadsResult?.isOk() ? uploadsResult.value : undefined;
  const ready = uploads?.filter((u) => u.ready);
  const { file } = useSearch({ from: "/summary" });
  const navigate = useNavigate();
  const upload = useUpload();
  // Без выбора смотрим последний загруженный
  if (uploadsResult && uploadsResult.isErr()) return <ErrorScreen error={uploadsResult.error} />;
  const chosen = ready?.find((u) => u._id === file) ?? ready?.[0];

  if (ready?.length === 0) {
    return (
      <Empty
        icon="chart-column"
        title="Сводке пока не из чего считать"
        description="Экспортируйте задачи в CSV в приложении «Задачи» и импортируйте файл сюда. Подойдёт и таблица из другого трекера с такими же столбцами."
        actions={<Button icon="file-input" onClick={upload}>Импортировать файл</Button>}
      />
    );
  }
  return (
    <Charts
      key={chosen?._id}
      file={chosen?._id}
      files={ready?.map((u) => ({ value: String(u._id), label: u.name.replace(/\.csv$/i, ""), description: u.last ? `${plural(u.rows, "задача", "задачи", "задач")} · по ${shown(u.last)}` : undefined }))}
      onFile={(id) => navigate({ to: "/summary", search: { file: Number(id) } })}
    />
  );
}

function Charts({ file, files, onFile }: { file?: Id<"uploads">; files?: { value: string; label: string; description?: string }[]; onFile: (id: string) => void }) {
  const [period, setPeriod] = useState("week");
  const [project, setProject] = useState("");
  const summaryResult = useQuery(api.summary.get, file ? { upload: file, period, project: project || undefined } : "skip");
  if (summaryResult && summaryResult.isErr()) return <ErrorScreen error={summaryResult.error} />;
  const summary = summaryResult?.value;
  const before = period === "week" ? "к прошлой неделе" : period === "month" ? "к прошлым 30 дням" : "к прошлому кварталу";
  const since = period === "week" ? "за неделю" : period === "month" ? "за 30 дней" : "за квартал";
  const step = period === "quarter" ? "неделям" : "дням";

  return (
    <>
      <Toolbar>
        <Select label="Файл" searchable allLabel={false} value={file ? String(file) : ""} onChange={onFile} options={files ?? []} />
        <Select label="Период" value={period} onChange={setPeriod} options={periods} />
        <Select label="Проект" allLabel="Все проекты" value={project} onChange={setProject} options={summary?.projects.map((name) => ({ value: name, label: name })) ?? []} />
      </Toolbar>
      {/* У соседних показателей разный вид графика: состав кольцом, заведённые столбиками, завершённые линией, остаток делениями */}
      <Grid>
        <Stat label="Задач в файле" parts={summary?.stages.map((s) => ({ label: s.status, value: s.count, tone: s.tone }))} info="Все задачи файла и сколько из них на каждом этапе" />
        <Stat label="Заведено" value={summary?.created} aside={since} bars={summary?.days.map((d) => d.created)} chartPlace="side" info={`Сколько новых задач появилось ${since}, столбики по ${step}`} />
        <Stat
          label="Завершено"
          value={summary?.done.value}
          aside={since}
          trend={summary?.days.map((d) => d.done)}
          trendTone="green"
          chartPlace="side"
          change={summary && { value: summary.done.change, label: before, better: "up" }}
          info={summary?.cycle.value != null ? `Сколько задач завершили ${since}. В среднем ${days(summary.cycle.value)} от появления задачи до завершения` : `Сколько задач завершили ${since}`}
        />
        <Stat
          label="Просрочено"
          value={summary?.overdue}
          aside={summary && `из ${summary.open} открытых`}
          progress={summary && { value: summary.overdue, max: summary.open, segments: summary.open <= 12, tone: "red" }}
          info={summary && `Незавершённые задачи, у которых срок прошёл к ${shown(summary.last)}, последнему дню в файле`}
        />
      </Grid>
      <Grid min={420}>
        {/* Успеваем ли: приходит больше, чем закрываем, или меньше */}
        <Card title="Заведено и завершено" description={`По ${step}`}>
          <LineChart
            ariaLabel="Заведено и завершено"
            data={summary?.days}
            category={(d) => d.day}
            curve="smooth"
            series={[
              { label: "Заведено", value: (d) => d.created, tone: "blue" },
              { label: "Завершено", value: (d) => d.done, tone: "green" },
              { label: "Завершено в прошлом периоде", value: (d) => d.doneBefore, tone: "green", dashed: true },
            ]}
          />
        </Card>
        {/* Нагрузка: у кого сколько ждёт, в работе и завершено */}
        <Card title="По исполнителям" description={`Незавершённые сейчас, завершённые ${since}`}>
          <BarChart
            ariaLabel="Задачи по исполнителям"
            data={summary?.people}
            category={(p) => p.name}
            start={(p) => <Avatar name={p.name} src={p.photo} size={20} />}
            orientation="horizontal"
            stacked
            series={summary?.stages.map((s, i) => ({ label: s.status, value: (p: { counts: number[] }) => p.counts[i] ?? 0, tone: s.tone })) ?? []}
            empty="У исполнителей нет задач"
          />
        </Card>
      </Grid>
      {/* Матрица активности: строка на исполнителя, клетка на день, чем больше завершил, тем насыщеннее */}
      <Card title="Кто когда завершал" description={`Завершённые задачи по ${step}, ${since}`}>
        <Heatmap ariaLabel="Завершённые задачи по исполнителям и дням" data={summary?.activity} row={(cell) => cell.name} start={(cell) => <Avatar name={cell.name} src={cell.photo} size={20} />} column={(cell) => cell.day} value={(cell) => cell.count} tone="green" empty="За период никто не завершал задачи" />
      </Card>
    </>
  );
}
