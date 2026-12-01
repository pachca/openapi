import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";

export function SplitScreen() {
  const [selected, setSelected] = useState<Id<"requests">>();
  const requests = useQuery(api.requests.list);
  const request = useQuery(api.requests.get, selected ? { id: selected } : "skip");

  return (
    <div>
      {requests?.map((r) => (
        <button key={r._id} onClick={() => setSelected(r._id)}>{r.title}</button>
      ))}
      {!selected ? <p>Выберите заявку</p> : request === undefined ? <p>Загрузка…</p> : <h2>{request?.title ?? "Заявки нет"}</h2>}
    </div>
  );
}
