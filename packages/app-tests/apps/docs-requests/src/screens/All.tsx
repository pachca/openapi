import { useState } from "react";
import { Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Badge, EmojiIcon, Empty, Person, Row, SearchInput, Select, Table, Text, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { STATUSES } from "../../shared/requests";
import { TONES, day, namesLine } from "../looks";

/** Раздел администратора: все заявки пространства. По столбцу «У кого» видно, у кого заявка застряла. */
export function AllScreen() {
  const me = useQuery(api.people.me);
  const requests = useQuery(api.requests.all, me?.isAdmin ? {} : "skip");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  if (me?.isAdmin === false) return <Empty icon="lock" title="Все заявки видит администратор пространства" />;

  const text = search.trim().toLowerCase();
  const found = requests?.filter((r) => (status === "all" || r.status === status) && `${r.title} ${r.authorName}`.toLowerCase().includes(text));

  return (
    <>
      {/* Поиск раздела стоит в шапке приложения, между вкладками и кнопкой: на сером фоне экрана его не ставят */}
      <SearchInput head value={search} onChange={setSearch} ariaLabel="Поиск заявок" placeholder="Заявка или автор…" />
      <Toolbar>
        <Text strong>{found ? `Заявок: ${found.length}` : "Заявки"}</Text>
        <Select variant="filter" label="Статус" value={status} onChange={setStatus} options={{ all: "Все статусы", ...STATUSES }} />
      </Toolbar>
      <Table
        ariaLabel="Все заявки"
        rows={found}
        rowKey={(r) => r.id}
        onOpen={(r) => navigate({ to: "/all/$id", params: { id: String(r.id) } })}
        empty={
          text || status !== "all" ? (
            <Empty icon="search" title="Ничего не нашлось" description="Проверьте поиск или выберите все статусы" />
          ) : (
            <Empty icon="clipboard-list" title="Заявок пока нет" description="Здесь появится каждая заявка, которую подадут сотрудники" />
          )
        }
        columns={[
          {
            title: "Заявка",
            cell: (r) => (
              <Row gap={8} wrap={false}>
                <EmojiIcon emoji={r.emoji} size={20} />
                <Text lines={1}>{r.title}</Text>
              </Row>
            ),
          },
          { title: "Статус", cell: (r) => <Badge tone={TONES[r.status]}>{STATUSES[r.status]}</Badge> },
          { title: "Автор", hideWhenNarrow: true, cell: (r) => <Person name={r.authorName} size={20} /> },
          { title: "У кого", hideWhenNarrow: true, cell: (r) => (r.status === "pending" ? namesLine(r.waits) : "") },
          { title: "Подана", hideWhenNarrow: true, align: "right", cell: (r) => day(r.created) },
        ]}
      />
      <Outlet />
    </>
  );
}
