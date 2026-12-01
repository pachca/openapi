import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS } from "../../shared/board";
import { errorText } from "../errors";
import { rubles } from "../money";
import { Avatar } from "../ui/Avatar";
import { Icon, PLUS } from "../ui/Dialog";
import { useMe } from "../useMe";
import { Details } from "./Details";
import { NewRequest } from "./NewRequest";

export function Board() {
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
  const [dragged, setDragged] = useState<Id<"requests">>();
  const [over, setOver] = useState<string>();
  const [error, setError] = useState("");

  if (me === undefined) return <main className="muted">Загрузка…</main>;
  const open = requests?.find((r) => r._id === openId); // удалённой заявки в списке нет, её окно закроется само

  const put = async (id: Id<"requests">, status: string) => {
    setError("");
    try {
      await move({ id, status });
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <main>
      <div className="bar">
        <div>
          <button className={mine ? "chip" : "chip on"} aria-pressed={!mine} onClick={() => setMine(false)}>
            Все заявки
          </button>
          <button className={mine ? "chip on" : "chip"} aria-pressed={mine} onClick={() => setMine(true)}>
            Мои
          </button>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon path={PLUS} /> Заявка
        </button>
      </div>
      {error && <p className="err">{error}</p>}
      {requests === undefined && <p className="empty">Загрузка…</p>}
      {requests && (
        <div className="board">
          {Object.entries(COLUMNS).map(([status, title]) => {
            const cards = requests.filter((r) => r.status === status);
            return (
              <section
                key={status}
                className={dragged !== undefined && over === status ? "column over" : "column"}
                onDragOver={(e) => {
                  if (dragged === undefined) return;
                  e.preventDefault();
                  setOver(status);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== undefined) void put(dragged, status);
                  setDragged(undefined);
                }}
              >
                <header>
                  <span>{title}</span>
                  <span>{cards.length}</span>
                </header>
                <ul>
                  {cards.map((r) => (
                    <li key={r._id}>
                      <Card
                        request={r}
                        draggable={me.isAdmin}
                        onOpen={() => setOpenId(r._id)}
                        onDrag={() => setDragged(r._id)}
                        onDrop={() => setDragged(undefined)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {adding && <NewRequest onClose={() => setAdding(false)} />}
      {open && <Details request={open} me={me} onMove={(status) => move({ id: open._id, status })} onClose={() => setOpenId(undefined)} />}
    </main>
  );
}

type CardProps = {
  request: { title: string; sum: number; category: string; authorName: string };
  draggable: boolean;
  onOpen: () => void;
  onDrag: () => void;
  onDrop: () => void;
};

/** Карточка не <button>: его нельзя перетащить в Firefox. Enter и пробел открывают её, как кнопку. */
function Card({ request, draggable, onOpen, onDrag, onDrop }: CardProps) {
  const category = CATEGORIES[request.category];
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      draggable={draggable}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onOpen();
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", request.title);
        onDrag();
      }}
      onDragEnd={onDrop}
    >
      <span className="tag" style={{ background: category?.tone }}>
        {category?.name ?? request.category}
      </span>
      <b>{request.title}</b>
      <footer>
        <span>{rubles(request.sum)}</span>
        <Avatar name={request.authorName} />
      </footer>
    </div>
  );
}
