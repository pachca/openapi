import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { List, ListItem, LoadMore } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function TaskList({ project }: { project: Id<"projects"> }) {
  const [limit, setLimit] = useState(20);
  const page = useQuery(api.tasks.page, { project, limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится длинный список, на экране прежний

  return (
    <>
      <List label="Задачи" empty="Задач пока нет">
        {shown?.tasks.map((task) => (
          <ListItem key={task._id} title={task.text} />
        ))}
      </List>
      <LoadMore hasMore={shown?.more ?? false} onLoad={() => setLimit(limit + 20)} />
    </>
  );
}
