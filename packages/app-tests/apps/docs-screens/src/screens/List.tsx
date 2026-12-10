import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Avatar, Button, Empty, Filter, List, ListItem, Badge, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { money, STATUSES, TONES } from "../../shared/items";
import { NewItem } from "./NewItem";

export function ListScreen() {
  const [args, setArgs] = useState({ status: "all", limit: 50 });
  const page = useQuery(api.items.page, args);
  const [shown, setShown] = useState(page);
  if (page !== shown && (page || args.limit === 50)) setShown(page); // пока грузится продолжение, на экране прежняя часть
  const [adding, setAdding] = useState(false);

  return (
    <>
      <Toolbar actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Запись</Button>}>
        <Filter label="Статус" value={args.status} onChange={(status) => setArgs({ status, limit: 50 })} options={{ all: "Все", ...STATUSES }} />
      </Toolbar>
      <List
        label="Записи"
        empty={<Empty icon="list" title="Здесь пока пусто" description="Добавьте запись, её увидят все сотрудники" />}
        hasMore={shown?.more ?? false}
        onLoadMore={() => setArgs({ ...args, limit: args.limit + 50 })}
      >
        {shown?.items.map((x) => (
          <ListItem
            key={x._id}
            render={<Link to="/items/$id" params={{ id: String(x._id) }} />}
            start={<Avatar name={x.ownerName} />}
            title={x.title}
            badge={<Badge tone={TONES[x.status]}>{STATUSES[x.status]}</Badge>}
            description={x.ownerName}
            meta={money(x.sum)}
          />
        ))}
      </List>
      {adding && <NewItem onClose={() => setAdding(false)} />}
    </>
  );
}
