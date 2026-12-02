import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Board, BoardCard } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { day, money, STATUSES, TONES } from "../../shared/items";

export function BoardScreen() {
  const items = useQuery(api.items.list);
  const setStatus = useMutation(api.items.setStatus);
  const navigate = useNavigate();

  return (
    <Board
      label="Записи"
      items={items}
      columns={Object.entries(STATUSES).map(([id, title]) => ({ id, title, tone: TONES[id] }))}
      columnOf={(x) => x.status}
      itemKey={(x) => x._id}
      onOpen={(x) => navigate({ to: "/items/$id", params: { id: String(x._id) } })}
      onMove={(x, status) => setStatus({ id: x._id, status })}
      canMove={(x) => x.canEdit}
      card={(x) => (
        <BoardCard
          title={x.title}
          meta={x.dueOn ? `${money(x.sum)}, до ${day(x.dueOn)}` : money(x.sum)}
          end={<Avatar name={x.ownerName} size={20} />}
        />
      )}
    />
  );
}
