import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Board, BoardCard, Button, Empty, Loading, Page, Badge, SearchInput, Segments, Toolbar, type BoardColumn } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "../../shared/board";
import { rubles } from "../money";
import { useMe } from "../useMe";
import { Details } from "./Details";
import { NewRequest } from "./RequestForm";

// Цвет кружка перед названием этапа
const TONES: Record<string, BoardColumn["tone"]> = { new: "red", approval: "yellow", paid: "green" };
const columns = Object.entries(COLUMNS).map(([id, title]) => ({ id, title, tone: TONES[id] }));

export function BoardScreen() {
  const me = useMe();
  const [author, setAuthor] = useState("all");
  const [search, setSearch] = useState("");
  const requests = useQuery(api.requests.board);
  // Карточка переезжает сразу. Если сервер откажет, она вернётся на место сама
  const move = useMutation(api.requests.move).withOptimisticUpdate((store, { id, status }) => {
    const all = store.getQuery(api.requests.board, {});
    if (all) store.setQuery(api.requests.board, {}, all.map((r) => (r._id === id ? { ...r, status } : r)));
  });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<Id<"requests">>();

  if (me === undefined) return <Page><Loading /></Page>;
  const open = requests?.find((r) => r._id === openId); // удалённой заявки в списке нет, её панель закроется сама
  const authors = [...new Map((requests ?? []).map((r) => [r.author, r.authorName]))];
  const picked = authors.some(([id]) => id === author) ? author : "all"; // последнюю заявку автора убрали: показываем всех
  const text = search.trim().toLowerCase();
  const found = requests?.filter((r) => (picked === "all" || r.author === picked) && r.title.toLowerCase().includes(text));

  return (
    <Page
      search={<SearchInput value={search} onChange={setSearch} ariaLabel="Поиск заявок" placeholder="Поиск заявок…" />}
      actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Заявка</Button>}
    >
      <Toolbar>
        {authors.length > 0 && (
          <Segments
            variant="chips"
            // Один ряд, что прокручивается вбок: на телефоне авторы не занимают пять строк над доской
            wrap={false}
            hideLabel
            label="Автор"
            value={picked}
            onChange={setAuthor}
            options={[
              { value: "all", label: "Все" },
              ...authors.map(([id, name]) => ({ value: id, label: name, start: <Avatar name={name} size={20} />, count: requests!.filter((r) => r.author === id).length })),
            ]}
          />
        )}
      </Toolbar>
      <Board
        ariaLabel="Заявки на закупку"
        items={found}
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
            note={r.comment}
            meta={rubles(r.sum)}
            end={<Avatar name={r.authorName} size={20} />}
          />
        )}
        empty={
          text ? (
            <Empty icon="search" title="Ничего не нашлось" description="Проверьте название или выберите всех авторов" />
          ) : (
            <Empty
              icon="shopping-cart"
              title="Заявок пока нет"
              description={`Добавьте первую, и она появится в колонке «${COLUMNS[FIRST_COLUMN]}»`}
            />
          )
        }
      />
      {adding && <NewRequest onClose={() => setAdding(false)} />}
      {open && (
        <Details
          request={open}
          me={me}
          onAuthor={() => {
            setAuthor(open.author);
            setOpenId(undefined);
          }}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </Page>
  );
}
