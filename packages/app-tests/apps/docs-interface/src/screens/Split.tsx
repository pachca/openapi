import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Card, Grid, List, ListItem, Loading, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function SplitScreen() {
  const [selected, setSelected] = useState<Id<"requests">>();
  const requests = useQuery(api.requests.list);
  const request = useQuery(api.requests.get, selected ? { id: selected } : "skip");

  return (
    <Grid min={280}>
      <List ariaLabel="Заявки">
        {requests?.map((r) => (
          <ListItem key={r._id} title={r.title} onClick={() => setSelected(r._id)} />
        ))}
      </List>
      {!selected ? (
        <Text tone="muted">Выберите заявку</Text>
      ) : request === undefined ? (
        <Loading />
      ) : (
        <Card title={request?.title ?? "Заявки нет"} />
      )}
    </Grid>
  );
}
