import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Board, BoardCard, Button, Empty, Filter, Loading, Page, Badge, Toolbar } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "../../shared/board";
import { rubles } from "../money";
import { useMe } from "../useMe";
import { Details } from "./Details";
import { NewRequest } from "./NewRequest";

const columns = Object.entries(COLUMNS).map(([id, title]) => ({ id, title }));

export function BoardScreen() {
  const me = useMe();
  const [mine, setMine] = useState(false);
  const requests = useQuery(api.requests.board, { mine });
  // Карточка переезжает сразу. Если сервер откажет, она вернётся на место сама
  const move = useMutation(api.requests.move).withOptimisticUpdate((store, { id, status }) => {
    const all = store.getQuery(api.requests.board, { mine });
    if (all) store.setQuery(api.requests.board, { mine }, all.map((r) => (r._id === id ? { ...r, status } : r)));
  });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<Id<"requests">>();

  if (me === undefined) return <Page><Loading /></Page>;
  const open = requests?.find((r) => r._id === openId); // удалённой заявки в списке нет, её окно закроется само

  return (
    <Page>
      <Toolbar actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Заявка</Button>}>
        <Filter label="Чьи заявки" value={mine ? "mine" : "all"} onChange={(value) => setMine(value === "mine")} options={{ all: "Все заявки", mine: "Мои" }} />
      </Toolbar>
      <Board
        label="Заявки на закупку"
        items={requests}
        columns={columns}
        columnOf={(r) => r.status}
        itemKey={(r) => r._id}
        canMove={() => me.isAdmin}
        onMove={(r, status) => move({ id: r._id, status })}
        onOpen={(r) => setOpenId(r._id)}
        card={(r) => (
          <BoardCard
            badge={<Badge tone={CATEGORIES[r.category]?.tone}>{CATEGORIES[r.category]?.name ?? r.category}</Badge>}
            title={r.title}
            meta={rubles(r.sum)}
            end={<Avatar name={r.authorName} size={20} />}
          />
        )}
        empty={
          <Empty
            icon="shopping-cart"
            title={mine ? "Ваших заявок пока нет" : "Заявок пока нет"}
            description={`Добавьте первую, и она появится в колонке «${COLUMNS[FIRST_COLUMN]}»`}
          />
        }
      />
      {adding && <NewRequest onClose={() => setAdding(false)} />}
      {open && <Details request={open} me={me} onMove={(status) => move({ id: open._id, status })} onClose={() => setOpenId(undefined)} />}
    </Page>
  );
}
