import { useState } from "react";
import { BarChart, Card, DonutChart, Grid, LineChart, Select, Sparkline, Stat, Table, toast, Toolbar } from "@pachca/app-react/ui";

// В приложении функция считает суммы за период на сервере и отдаёт готовые ряды, а не все записи
const MONTHS = [
  { month: "2026-07", tech: 180000, soft: 150000, office: 40000 },
  { month: "2026-08", tech: 240000, soft: 150000, office: 38000 },
  { month: "2026-09", tech: 610000, soft: 165000, office: 72000 },
  { month: "2026-10", tech: 455000, soft: 170000, office: 66000 },
  { month: "2026-11", tech: 380000, soft: 170000, office: 58000 },
  { month: "2026-12", tech: 520000, soft: 185000, office: 110000 },
];
const WEEKS = [
  { week: "2026-11-16", created: 31, closed: 27 },
  { week: "2026-11-23", created: 38, closed: 36 },
  { week: "2026-11-30", created: 44, closed: 40 },
  { week: "2026-12-07", created: 41, closed: 45 },
];
const TEAMS = [
  { team: "Продажи", sum: 612000, hours: [4.2, 4.8, 5.1, 5, 5.4, 5.5] },
  { team: "Разработка", sum: 488500, hours: [2.1, 1.9, 1.7, 1.6, 1.5, 1.4] },
  { team: "Маркетинг", sum: 251000, hours: [12, 11.5, 10.8, 9.9, 9.6, 9.2] },
  { team: "Офис", sum: 41200, hours: [3, 3.2, 2.9, 3.1, 3, 2.8] },
];
const last = (values: number[]) => values[values.length - 1] ?? 0;

/**
 * Экран статистики, сверху вниз: период и отбор, которые остаются наверху, главные показатели, главный график во всю
 * ширину, два графика рядом и таблица с разбивкой. У каждого графика своя карточка с заголовком. В узком окне показатели и
 * графики встают в одну колонку сами.
 */
export function Dashboard() {
  const [period, setPeriod] = useState("half");
  const [team, setTeam] = useState("all");
  return (
    <>
      <Toolbar>
        <Select label="Период" value={period} onChange={setPeriod} options={{ month: "За месяц", quarter: "За квартал", half: "За полгода" }} />
        <Select label="Отдел" value={team} onChange={setTeam} options={{ all: "Все отделы", sales: "Продажи", dev: "Разработка" }} />
      </Toolbar>

      {/* Показатель отвечает на один вопрос: число, с чем его сравнить и куда оно движется */}
      <Grid>
        <Stat
          label="Открытые заявки"
          value={28}
          trend={[19, 22, 21, 25, 24, 28]}
          change={{ value: 17, label: "к прошлой неделе", better: "down" }}
          info="Заявки, которые ещё никто не закрыл. Рост очереди это ухудшение, поэтому строка красная"
          onClick={() => toast("Открыли список заявок")}
        />
        {/* У соседних показателей разный вид графика: линия, кольцо плана, столбики, а где график не нужен, его нет */}
        <Stat label="Бюджет декабря" value="1,96 млн ₽" aside="из 3,2 млн ₽" goal={{ value: 62, max: 100 }} hint="осталось 1 240 000 ₽" />
        <Stat label="Среднее время ответа" value="3,3 ч" aside="цель 4 ч" bars={[260, 250, 245, 230, 215, 200]} barsTone="green" chartPlace="side" change={{ value: -12.5, label: "к ноябрю", better: "down" }} />
        {/* Подпись, которой рядом с длинным числом тесно, встаёт строкой под ним */}
        <Stat label="Ответы бота" value={1234567} aside="12,5% вызовов" change={{ value: 4, label: "к ноябрю", better: "up" }} />
      </Grid>

      <Card title="Расходы по месяцам" description="По статьям, ₽">
        <BarChart
          ariaLabel="Расходы по месяцам"
          data={MONTHS}
          category={(row) => row.month}
          stacked
          format="currency"
          series={[
            { label: "Техника", value: (row) => row.tech },
            { label: "Программы", value: (row) => row.soft },
            { label: "Офис", value: (row) => row.office },
          ]}
        />
      </Card>

      <Grid min={320}>
        <Card title="Заявки по неделям">
          <LineChart
            ariaLabel="Заявки по неделям"
            data={WEEKS}
            category={(row) => row.week}
            series={[
              { label: "Создано", value: (row) => row.created },
              { label: "Закрыто", value: (row) => row.closed },
            ]}
          />
        </Card>
        <Card title="Расходы по отделам">
          <DonutChart ariaLabel="Расходы по отделам" data={TEAMS} category={(row) => row.team} value={(row) => row.sum} format="currency" />
        </Card>
      </Grid>

      <Card title="Время ответа по отделам" padding="none">
        <Table
          ariaLabel="Время ответа по отделам"
          rows={TEAMS}
          rowKey={(row) => row.team}
          columns={[
            { title: "Отдел", cell: (row) => row.team },
            { title: "За 6 недель", cell: (row) => <Sparkline ariaLabel={`Время ответа, ${row.team}`} values={row.hours} tone={last(row.hours) > (row.hours[0] ?? 0) ? "red" : "green"} width={96} height={24} />, hideWhenNarrow: true },
            { title: "Сейчас", cell: (row) => `${last(row.hours).toLocaleString("ru-RU")} ч`, align: "right" },
          ]}
        />
      </Card>
    </>
  );
}
