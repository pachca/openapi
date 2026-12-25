import { useMutation, useQuery } from "@pachca/app-react";
import { Heading, IconButton, List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Queue() {
  const waiting = useQuery(api.queue.list, { state: "pending" });
  const failed = useQuery(api.queue.list, { state: "failed" });
  const cancel = useMutation(api.queue.cancel);
  return (
    <>
      <Heading>Ждут</Heading>
      <List ariaLabel="Ждут" empty="Очередь пуста">
        {waiting?.map((j) => (
          <ListItem
            key={j._id}
            title={j.fn}
            meta={new Date(j.runAt).toLocaleString("ru")}
            end={j.scheduleId && <IconButton icon="x" label="Отменить" onClick={() => cancel({ id: j.scheduleId! })} />}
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
