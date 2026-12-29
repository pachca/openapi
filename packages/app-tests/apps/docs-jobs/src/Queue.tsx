import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Heading, IconButton, List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Queue() {
  const waitingResult = useQuery(api.queue.list, { state: "pending" });
  const failedResult = useQuery(api.queue.list, { state: "failed" });
  const cancel = useMutation(api.queue.cancel);
  if (waitingResult && waitingResult.isErr()) return <ErrorScreen error={waitingResult.error} />;
  const waiting = waitingResult?.value;
  if (failedResult && failedResult.isErr()) return <ErrorScreen error={failedResult.error} />;
  const failed = failedResult?.value;
  return (
    <>
      <Heading>Ждут</Heading>
      <List ariaLabel="Ждут" empty="Очередь пуста">
        {waiting?.map((j) => (
          <ListItem
            key={j._id}
            title={j.fn}
            meta={new Date(j.runAt).toLocaleString("ru")}
            end={j.mine && j.scheduleId && <IconButton icon="x" label="Отменить" onClick={() => cancel({ id: j.scheduleId! })} />}
          />
        ))}
      </List>
      <Heading>Не выполнились</Heading>
      <List ariaLabel="Не выполнились" empty="Ошибок нет">
        {failed?.map((j) => (
          <ListItem key={j._id} title={j.fn} description={`${j.errorCode}: ${j.error}`} />
        ))}
      </List>
    </>
  );
}
