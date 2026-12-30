import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Card, Grid, List, ListItem, Loading, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function SplitScreen() {
  const [selected, setSelected] = useState<Id<"requests">>();
  const requestsResult = useQuery(api.requests.list);
  const requests = requestsResult?.isOk() ? requestsResult.value : undefined;
  const requestResult = useQuery(api.requests.get, selected ? { id: selected } : "skip");

  if (requestsResult && requestsResult.isErr()) return <ErrorScreen error={requestsResult.error} />;
  if (requestResult && requestResult.isErr()) return <ErrorScreen error={requestResult.error} />;
  const request = requestResult?.value;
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
