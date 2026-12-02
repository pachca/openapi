import { useQuery } from "@pachca/app-react";
import { Grid, Loading, Stat } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { money, STATUSES } from "../../shared/items";

export function NumbersScreen() {
  const items = useQuery(api.items.list);
  if (items === undefined) return <Loading />;
  const sumOf = (list: typeof items) => money(list.reduce((sum, x) => sum + x.sum, 0));

  return (
    <Grid>
      <Stat label="Всего" value={items.length} hint={sumOf(items)} />
      {Object.entries(STATUSES).map(([status, title]) => {
        const part = items.filter((x) => x.status === status);
        return (
          <Stat key={status} label={title} value={part.length} hint={sumOf(part)} progress={{ value: part.length, max: items.length }} />
        );
      })}
    </Grid>
  );
}
