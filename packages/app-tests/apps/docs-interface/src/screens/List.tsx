import { Link, Outlet, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Checkbox, Empty, List, ListItem } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function ListScreen() {
  const { status } = useSearch({ from: "/requests" });
  const requestsResult = useQuery(api.requests.list);
  const requests = requestsResult?.isOk() ? requestsResult.value : undefined;
  const setDone = useMutation(api.requests.setDone).withOptimisticUpdate((store, { id, done }) => {
    const list = store.getQuery(api.requests.list, {});
    if (list) store.setQuery(api.requests.list, {}, list.map((r) => (r._id === id ? { ...r, done } : r)));
  });

  // Пока запрос не ответил, requests равно undefined: список рисует заготовки строк
  if (requestsResult && requestsResult.isErr()) return <ErrorScreen error={requestsResult.error} />;
  const shown = status === "done" ? requests?.filter((r) => r.done) : requests;

  return (
    <>
      <List
        ariaLabel="Заявки"
        empty={<Empty title="Заявок нет" actions={<Button render={<Link to="/requests/new" />}>Создать</Button>} />}
      >
        {shown?.map((r) => (
          <ListItem
            key={r._id}
            title={r.title}
            done={r.done}
            start={<Checkbox label="Куплено" hideLabel checked={r.done} onChange={(done) => setDone({ id: r._id, done })} />}
            render={<Link to="/requests/$id" params={{ id: String(r._id) }} />}
          />
        ))}
      </List>
      <Outlet /> {/* панель заявки, открытой по своему адресу */}
    </>
  );
}
