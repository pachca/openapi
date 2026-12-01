import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";

export function TaskList({ project }: { project: Id<"projects"> }) {
  const [limit, setLimit] = useState(20);
  const page = useQuery(api.tasks.page, { project, limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится длинный список, на экране прежний

  if (!shown) return <p>Загрузка…</p>;
  return (
    <>
      <ul>
        {shown.tasks.map((task) => (
          <li key={task._id}>{task.text}</li>
        ))}
      </ul>
      {shown.more && <button onClick={() => setLimit(limit + 20)}>Показать ещё</button>}
    </>
  );
}
