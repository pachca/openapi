import { useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { errorText } from "../errors";

export function ListScreen() {
  const { status } = useSearch({ from: "/" });
  const requests = useQuery(api.requests.list);
  const [error, setError] = useState("");
  const setDone = useMutation(api.requests.setDone).withOptimisticUpdate((store, { id, done }) => {
    const list = store.getQuery(api.requests.list, {});
    if (list) store.setQuery(api.requests.list, {}, list.map((r) => (r._id === id ? { ...r, done } : r)));
  });

  if (requests === undefined) return <p className="muted">Загрузка…</p>;
  const shown = status === "done" ? requests.filter((r) => r.done) : requests;
  if (shown.length === 0) return <p>Заявок нет. <Link to="/new">Создать</Link></p>;

  return (
    <section>
      {error && <p>{error}</p>}
      <ul>
        {shown.map((r) => (
          <li key={r._id}>
            <input
              type="checkbox"
              checked={r.done}
              onChange={(e) => {
                setError("");
                setDone({ id: r._id, done: e.target.checked }).catch((err) => setError(errorText(err)));
              }}
            />
            <Link to="/requests/$id" params={{ id: String(r._id) }}>{r.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
