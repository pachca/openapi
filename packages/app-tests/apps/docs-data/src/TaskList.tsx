import { usePaginatedQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function TaskList({ project }: { project: Id<"projects"> }) {
  const tasks = usePaginatedQuery(api.tasks.page, { project }, { initialNumItems: 20 });

  // Дальше на экране ничего нет: следующая страница грузится сама, когда конец показался при прокрутке
  return (
    <List ariaLabel="Задачи" empty="Задач пока нет" hasMore={tasks.hasMore} onLoadMore={tasks.loadMore}>
      {tasks.results?.map((task) => (
        <ListItem key={task._id} title={task.text} />
      ))}
    </List>
  );
}
