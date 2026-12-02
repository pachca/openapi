import { useQuery } from "@pachca/app-react";
import { BarChart, Card, Grid, Loading, Stat } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { money, STATUSES, TONES } from "../../shared/items";

/** Месяц, когда запись завели, `ГГГГ-ММ`: график подпишет его «дек». */
const monthOf = (item: { _creationTime: number }) => new Date(item._creationTime).toLocaleDateString("sv-SE").slice(0, 7);

export function NumbersScreen() {
  const items = useQuery(api.items.list);
  if (items === undefined) return <Loading />;
  const total = (list: typeof items) => list.reduce((sum, x) => sum + x.sum, 0);
  const months = [...new Set(items.map(monthOf))].sort().slice(-12);

  return (
    <>
      <Grid>
        <Stat label="Всего" value={items.length} hint={money(total(items))} trend={months.map((month) => items.filter((x) => monthOf(x) === month).length)} />
        {Object.entries(STATUSES).map(([status, title]) => {
          const part = items.filter((x) => x.status === status);
          return (
            <Stat key={status} label={title} value={part.length} hint={money(total(part))} progress={{ value: part.length, max: items.length }} />
          );
        })}
      </Grid>
      <Card title="Сумма по месяцам" description="По месяцу, когда запись завели">
        <BarChart
          label="Сумма по месяцам"
          data={months}
          category={(month) => month}
          stacked
          format="currency"
          series={Object.entries(STATUSES).map(([status, title]) => ({
            label: title,
            tone: TONES[status],
            value: (month) => total(items.filter((x) => x.status === status && monthOf(x) === month)),
          }))}
        />
      </Card>
    </>
  );
}
