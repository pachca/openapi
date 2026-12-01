import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn, period } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";
import { errorText } from "../errors";
import { Avatar } from "../ui/Avatar";

export function InboxScreen() {
  const requests = useQuery(api.requests.inbox);
  const decide = useMutation(api.requests.decide);
  const [error, setError] = useState("");

  const answer = async (id: Id<"requests">, approve: boolean) => {
    setError("");
    try {
      await decide({ id, approve });
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (requests === undefined) return <p className="muted">Загрузка…</p>;

  return (
    <section>
      {error && <p className="err">{error}</p>}
      {requests.length === 0 && <p className="empty">Заявок на согласование нет</p>}
      <ul className="list">
        {requests.map((r) => (
          <li key={r._id}>
            <Avatar name={r.authorName ?? "Сотрудник"} size={40} />
            <div className="grow">
              <b>{r.authorName ?? "Сотрудник"}</b>
              <p>
                {KINDS[r.kind]}, {period(r.startsOn, r.endsOn)}, дней: {daysIn(r.startsOn, r.endsOn)}
              </p>
              {r.comment && <p className="muted">{r.comment}</p>}
            </div>
            <div className="buttons">
              <button className="btn primary" onClick={() => answer(r._id, true)}>
                Согласовать
              </button>
              <button className="btn" onClick={() => answer(r._id, false)}>
                Отклонить
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
