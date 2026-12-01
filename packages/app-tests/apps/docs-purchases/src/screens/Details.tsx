import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "../../shared/board";
import { errorText } from "../errors";
import { rubles } from "../money";
import { Avatar } from "../ui/Avatar";
import { Dialog } from "../ui/Dialog";

type Props = {
  request: { _id: Id<"requests">; _creationTime: number; title: string; sum: number; category: string; status: string; author: string; authorName: string };
  me: { id: string; isAdmin: boolean };
  onMove: (status: string) => Promise<unknown>;
  onClose: () => void;
};

export function Details({ request, me, onMove, onClose }: Props) {
  const remove = useMutation(api.requests.remove);
  const [error, setError] = useState("");
  const canRemove = me.isAdmin || (request.author === me.id && request.status === FIRST_COLUMN);

  const run = async (job: Promise<unknown>) => {
    setError("");
    try {
      await job;
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog title={request.title} onClose={onClose}>
      {error && <p className="err">{error}</p>}
      <dl className="facts">
        <dt>Сумма</dt>
        <dd>{rubles(request.sum)}</dd>
        <dt>Категория</dt>
        <dd>{CATEGORIES[request.category]?.name ?? request.category}</dd>
        <dt>Кто просит</dt>
        <dd>
          <Avatar name={request.authorName} /> {request.authorName}
        </dd>
        <dt>Подана</dt>
        <dd>{new Date(request._creationTime).toLocaleDateString("ru-RU")}</dd>
        {!me.isAdmin && <dt>Статус</dt>}
        {!me.isAdmin && <dd>{COLUMNS[request.status]}</dd>}
      </dl>
      {me.isAdmin && (
        <label className="field">
          <span>Статус</span>
          <select value={request.status} onChange={(e) => run(onMove(e.target.value))}>
            {Object.entries(COLUMNS).map(([status, title]) => (
              <option key={status} value={status}>
                {title}
              </option>
            ))}
          </select>
        </label>
      )}
      {canRemove && (
        <div className="actions">
          <button className="btn danger" onClick={() => run(remove({ id: request._id }))}>
            Удалить заявку
          </button>
        </div>
      )}
    </Dialog>
  );
}
