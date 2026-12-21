import { BarChart, Card, DonutChart, Grid, Heatmap, LineChart, PieChart, RadarChart, RadialChart } from "@pachca/app-react/ui";

const MONTHS = [
  { month: "2026-09", tech: 610000, soft: 165000 },
  { month: "2026-10", tech: 455000, soft: 170000 },
  { month: "2026-11", tech: 380000, soft: 170000 },
  { month: "2026-12", tech: 520000, soft: 185000 },
];
const TEAMS = [
  { team: "Продажи", sum: 612000, plan: 112 },
  { team: "Разработка", sum: 488500, plan: 96 },
  { team: "Маркетинг", sum: 251000, plan: 74 },
  { team: "Бухгалтерия", sum: 96400, plan: 58 },
];
const WEEKS = [
  { week: "2026-11-16", created: 31, closed: 27, before: 24 },
  { week: "2026-11-23", created: 38, closed: 36, before: 30 },
  { week: "2026-11-30", created: 44, closed: 40, before: 35 },
  { week: "2026-12-07", created: 41, closed: 45, before: 33 },
];
// Заявки по дням недели и часам: пик к полудню, в пятницу спад
const HOURS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"].flatMap((day, d) =>
  ["09", "10", "11", "12", "13", "14", "15", "16", "17"].map((hour, h) => ({ day, hour: `${hour}:00`, count: Math.max(0, Math.round(9 - Math.abs(h - 3) * 1.7 - (d === 4 ? 3 : 0) + ((d * 5 + h * 3) % 3))) }))
);
const GOALS = [
  { name: "Продажи", done: 72 },
  { name: "Отзывы", done: 48 },
  { name: "Сроки", done: 91 },
];
const SKILLS = [
  { name: "Скорость", a: 82, b: 64 },
  { name: "Качество", a: 70, b: 88 },
  { name: "Цена", a: 55, b: 72 },
  { name: "Сервис", a: 90, b: 60 },
  { name: "Сроки", a: 66, b: 78 },
];

/**
 * Какой график под какой вопрос. Заголовок карточки здесь это вопрос, на который график отвечает. Легенду, подсказку,
 * загрузку и таблицу для экранного диктора график рисует сам, ему нужны только строки и функции, которые берут из
 * строки подпись и число.
 */
export function ChartKinds() {
  return (
    <Grid min={320}>
      <Card title="Сколько по периодам или группам" description="BarChart, с stacked столбец делится на части">
        <BarChart
          ariaLabel="Расходы по месяцам"
          data={MONTHS}
          category={(row) => row.month}
          stacked
          format="currency"
          series={[
            { label: "Техника", value: (row) => row.tech },
            { label: "Программы", value: (row) => row.soft },
          ]}
        />
      </Card>
      <Card title="Кто выше, когда подписи длинные" description="BarChart с orientation horizontal, цвет столбца по строке через tone">
        <BarChart
          ariaLabel="Выполнение плана"
          data={TEAMS}
          category={(row) => row.team}
          orientation="horizontal"
          format="percent"
          series={[{ label: "План", value: (row) => row.plan }]}
          tone={(row) => (row.plan >= 100 ? "green" : row.plan >= 80 ? "yellow" : "red")}
        />
      </Card>
      <Card title="Как менялось со временем" description="LineChart, несколько рядов сравнивают на одних осях">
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
      <Card title="Лучше или хуже, чем раньше" description="LineChart: прошлый период вторым рядом с dashed, пунктиром того же цвета">
        <LineChart
          ariaLabel="Закрыто заявок: сейчас и месяц назад"
          data={WEEKS}
          category={(row) => row.week}
          curve="smooth"
          series={[
            { label: "Закрыто", value: (row) => row.closed, tone: "blue" },
            { label: "Месяц назад", value: (row) => row.before, tone: "blue", dashed: true },
          ]}
        />
      </Card>
      <Card title="Объём во времени" description="LineChart с area и dots: заливка под линией и точки">
        <LineChart ariaLabel="Создано заявок" data={WEEKS} category={(row) => row.week} area dots series={[{ label: "Создано", value: (row) => row.created }]} />
      </Card>
      <Card title="Из чего состоит целое" description="DonutChart: сумма в центре, мелкие доли сам складывает в «Другое»">
        <DonutChart ariaLabel="Расходы по отделам" data={TEAMS} category={(row) => row.team} value={(row) => row.sum} format="currency" />
      </Card>
      <Card title="Доли без суммы" description="PieChart: те же доли сплошным кругом">
        <PieChart ariaLabel="Расходы по отделам" data={TEAMS} category={(row) => row.team} value={(row) => row.sum} format="currency" />
      </Card>
      <Card title="Сколько сделано от цели" description="RadialChart: кольцо на показатель, shape half рисует полукруг">
        <RadialChart ariaLabel="Цели квартала" data={GOALS} category={(row) => row.name} value={(row) => row.done} format="percent" />
      </Card>
      <Card title="Когда и у кого больше всего" description="Heatmap: строка на день недели или сотрудника, клетка тем насыщеннее, чем больше значение">
        <Heatmap ariaLabel="Заявки по дням недели и часам" data={HOURS} row={(cell) => cell.day} column={(cell) => cell.hour} value={(cell) => cell.count} />
      </Card>
      <Card title="Несколько показателей на общих осях" description="RadarChart: один объект или сравнение двух">
        <RadarChart
          ariaLabel="Сравнение команд"
          data={SKILLS}
          category={(row) => row.name}
          series={[
            { label: "Команда А", value: (row) => row.a },
            { label: "Команда Б", value: (row) => row.b },
          ]}
        />
      </Card>
    </Grid>
  );
}
