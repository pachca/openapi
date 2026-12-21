import { addDays, BarChart, BarList, Card, DonutChart, Grid, Heatmap, LineChart, PieChart, RadarChart, RadialChart, Sparkline, Table } from "@pachca/app-react/ui";

export function BarChartExample() {
  const months = [
    { month: "2026-07", tech: 180000, soft: 150000, office: 40000 },
    { month: "2026-08", tech: 240000, soft: 150000, office: 38000 },
    { month: "2026-09", tech: 610000, soft: 165000, office: 72000 },
    { month: "2026-10", tech: 455000, soft: 170000, office: 66000 },
    { month: "2026-11", tech: 380000, soft: 170000, office: 58000 },
    { month: "2026-12", tech: 520000, soft: 185000, office: 110000 },
  ];
  return (
    <Card title="Расходы по месяцам" description="Второе полугодие 2026">
      <BarChart
        ariaLabel="Расходы по месяцам"
        data={months}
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
  );
}

export function LineChartExample() {
  const created = [31, 28, 35, 40, 38, 44, 46, 41];
  const closed = [27, 30, 29, 36, 39, 40, 43, 45];
  const weeks = created.map((count, i) => ({
    week: addDays("2026-10-12", i * 7),
    created: count,
    closed: closed[i],
  }));
  return (
    <Card title="Заявки по неделям">
      <LineChart
        ariaLabel="Заявки по неделям"
        data={weeks}
        category={(row) => row.week}
        series={[
          { label: "Создано", value: (row) => row.created },
          { label: "Закрыто", value: (row) => row.closed },
        ]}
      />
    </Card>
  );
}

/** Этот период сплошной линией, прошлый пунктиром того же цвета: видно, лучше стало или хуже. */
export function LineChartCompareExample() {
  const now = [12, 15, 14, 19, 22, 9, 6];
  const before = [10, 13, 16, 15, 17, 8, 4];
  const days = now.map((count, i) => ({ day: addDays("2026-12-14", i), now: count, before: before[i] }));
  return (
    <Card title="Закрытые заявки" description="Эта неделя и прошлая">
      <LineChart
        ariaLabel="Закрытые заявки: эта неделя и прошлая"
        data={days}
        category={(row) => row.day}
        curve="smooth"
        series={[
          { label: "Эта неделя", value: (row) => row.now, tone: "blue" },
          { label: "Прошлая неделя", value: (row) => row.before, tone: "blue", dashed: true },
        ]}
      />
    </Card>
  );
}

/** Матрица активности: когда приходят заявки по дням недели и часам. */
export function HeatmapExample() {
  const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"];
  const hours = ["09", "10", "11", "12", "13", "14", "15", "16", "17", "18"];
  const cells = days.flatMap((day, d) => hours.map((hour, h) => ({ day, hour: `${hour}:00`, count: Math.max(0, Math.round(9 - Math.abs(h - 2 - (d % 3)) * 1.6 + ((d * 7 + h * 3) % 4))) })));
  return (
    <Card title="Когда приходят заявки" description="По дням недели и часам, декабрь">
      <Heatmap ariaLabel="Заявки по дням недели и часам" data={cells} row={(cell) => cell.day} column={(cell) => cell.hour} value={(cell) => cell.count} />
    </Card>
  );
}

export function DonutChartExample() {
  const teams = [
    { team: "Продажи", sum: 612000 },
    { team: "Разработка", sum: 488500 },
    { team: "Маркетинг", sum: 251000 },
    { team: "Бухгалтерия", sum: 96400 },
    { team: "Офис", sum: 41200 },
  ];
  return (
    <Card title="Расходы по отделам" description="Декабрь 2026">
      <DonutChart
        ariaLabel="Расходы по отделам"
        data={teams}
        category={(row) => row.team}
        value={(row) => row.sum}
        format="currency"
      />
    </Card>
  );
}

export function PieChartExample() {
  const teams = [
    { team: "Продажи", sum: 612000 },
    { team: "Разработка", sum: 488500 },
    { team: "Маркетинг", sum: 251000 },
    { team: "Бухгалтерия", sum: 96400 },
    { team: "Офис", sum: 41200 },
  ];
  return (
    <Card title="Расходы по отделам" description="Декабрь 2026">
      <PieChart
        ariaLabel="Расходы по отделам"
        data={teams}
        category={(row) => row.team}
        value={(row) => row.sum}
        format="currency"
      />
    </Card>
  );
}

export function RadialChartExample() {
  const goals = [
    { name: "Продажи", done: 72 },
    { name: "Отзывы", done: 48 },
    { name: "Сроки", done: 91 },
  ];
  return (
    <Card title="Цели квартала">
      <RadialChart
        ariaLabel="Цели квартала"
        data={goals}
        category={(row) => row.name}
        value={(row) => row.done}
        format="percent"
      />
    </Card>
  );
}

export function RadarChartExample() {
  const skills = [
    { name: "Скорость", a: 82, b: 64 },
    { name: "Качество", a: 70, b: 88 },
    { name: "Цена", a: 55, b: 72 },
    { name: "Сервис", a: 90, b: 60 },
    { name: "Сроки", a: 66, b: 78 },
    { name: "Поддержка", a: 48, b: 85 },
  ];
  return (
    <Card title="Сравнение команд">
      <RadarChart
        ariaLabel="Сравнение команд"
        data={skills}
        category={(row) => row.name}
        series={[
          { label: "Команда А", value: (row) => row.a },
          { label: "Команда Б", value: (row) => row.b },
        ]}
      />
    </Card>
  );
}

export function SparklineExample() {
  const teams = [
    { team: "Служба поддержки", hours: [2.1, 1.9, 1.7, 1.6, 1.5, 1.4] },
    { team: "Бухгалтерия", hours: [4.2, 4.8, 5.1, 5, 5.4, 5.5] },
    { team: "Юристы", hours: [12, 11.5, 10.8, 9.9, 9.6, 9.2] },
  ];
  const last = (hours: number[]) => hours[hours.length - 1]!;
  return (
    <Table
      ariaLabel="Время ответа"
      rows={teams}
      rowKey={(row) => row.team}
      columns={[
        { title: "Отдел", cell: (row) => row.team },
        {
          title: "За 6 недель",
          cell: (row) => (
            <Sparkline
              ariaLabel={`Время ответа, ${row.team}`}
              values={row.hours}
              tone={last(row.hours) > row.hours[0]! ? "red" : "green"}
              width={96}
              height={24}
            />
          ),
          hideWhenNarrow: true,
        },
        { title: "Сейчас", cell: (row) => `${last(row.hours).toLocaleString("ru-RU")} ч`, align: "right" },
      ]}
    />
  );
}

export function BarListExample() {
  return (
    <Grid min={260}>
      <BarList
        ariaLabel="Заявки по отделам"
        items={[
          { label: "Продажи", value: 28 },
          { label: "Разработка", value: 19 },
          { label: "Маркетинг", value: 12 },
          { label: "Офис", value: 5 },
        ]}
      />
      {/* Доли от total: значок у лидера и у своего варианта, лишние строки свёрнуты в «и ещё» */}
      <BarList
        ariaLabel="Где празднуем конец года"
        total={24}
        max={3}
        moreLabel={(count) => `и ещё ${count}`}
        items={[
          { label: "Грузинская кухня", value: 11, icon: "trophy", tone: "yellow" },
          { label: "Итальянская кухня", value: 7, icon: "check", tone: "blue" },
          { label: "Азиатская кухня", value: 4 },
          { label: "Бургеры", value: 2 },
        ]}
      />
    </Grid>
  );
}
