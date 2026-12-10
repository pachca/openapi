import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function TaskList({ project }: { project: Id<"projects"> }) {
  const [limit, setLimit] = useState(20);
  const page = useQuery(api.tasks.page, { project, limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится длинный список, на экране прежний

  // Дальше на экране ничего нет: следующая часть грузится сама, когда конец показался при прокрутке
  return (
    <List label="Задачи" empty="Задач пока нет" hasMore={shown?.more ?? false} onLoadMore={() => setLimit(limit + 20)}>
      {shown?.tasks.map((task) => (
        <ListItem key={task._id} title={task.text} />
      ))}
    </List>
  );
}
