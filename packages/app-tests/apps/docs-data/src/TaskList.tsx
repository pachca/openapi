import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function TaskList({ project }: { project: Id<"projects"> }) {
  const [limit, setLimit] = useState(20);
  const page = useQuery(api.tasks.page, { project, limit });

  // Дальше на экране ничего нет: следующая часть грузится сама, когда конец показался при прокрутке
  return (
    <List ariaLabel="Задачи" empty="Задач пока нет" hasMore={page?.more} onLoadMore={() => setLimit(limit + 20)}>
      {page?.tasks.map((task) => (
        <ListItem key={task._id} title={task.text} />
      ))}
    </List>
  );
}
