import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function Queue() {
  const waiting = useQuery(api.queue.list, { state: "pending" });
  const failed = useQuery(api.queue.list, { state: "failed" });
  const cancel = useMutation(api.queue.cancel);
  return (
    <section>
      <h2>Ждут</h2>
      <ul>
        {waiting?.map((j) => (
          <li key={j._id}>
            {j.fn}, {new Date(j.runAt).toLocaleString("ru")} <button onClick={() => cancel({ id: j._id })}>Отменить</button>
          </li>
        ))}
      </ul>
      <h2>Не выполнились</h2>
      <ul>
        {failed?.map((j) => (
          <li key={j._id}>
            {j.fn}: {j.errorCode} {j.error}
          </li>
        ))}
      </ul>
    </section>
  );
}
