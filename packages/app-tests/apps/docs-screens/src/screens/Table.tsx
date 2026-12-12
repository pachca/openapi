import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Empty, Person, Table, Badge } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { day, money, STATUSES, TONES } from "../../shared/items";

export function TableScreen() {
  const [limit, setLimit] = useState(50);
  const page = useQuery(api.items.page, { status: "all", limit });

  return (
    <Table
      label="Записи"
      rows={page?.items}
      rowKey={(x) => x._id}
      rowLink={(x) => <Link to="/items/$id" params={{ id: String(x._id) }} />}
      hasMore={page?.more}
      onLoadMore={() => setLimit(limit + 50)}
      empty={<Empty icon="table-2" title="Записей пока нет" description="Добавьте первую на вкладке «Список»" />}
      columns={[
        { title: "Название", cell: (x) => x.title },
        { title: "Статус", cell: (x) => <Badge tone={TONES[x.status]}>{STATUSES[x.status]}</Badge> },
        { title: "Кто завёл", cell: (x) => <Person name={x.ownerName} />, hideInPanel: true },
        { title: "Срок", cell: (x) => x.dueOn && day(x.dueOn), hideInPanel: true },
        { title: "Сумма", cell: (x) => money(x.sum), align: "right", hideInPanel: true },
      ]}
    />
  );
}
