import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn, period } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";
import { errorText } from "../errors";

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
      <h1>На согласование</h1>
      {error && <p className="err">{error}</p>}
      {requests.length === 0 && <p className="muted">Заявок нет</p>}
      <ul>
        {requests.map((r) => (
          <li key={r._id}>
            <b>{r.authorName ?? "Сотрудник"}</b>: {KINDS[r.kind]}, {period(r.startsOn, r.endsOn)}, дней: {daysIn(r.startsOn, r.endsOn)}
            {r.comment && <div className="muted">{r.comment}</div>}
            <div>
              <button onClick={() => answer(r._id, true)}>Согласовать</button>
              <button onClick={() => answer(r._id, false)}>Отклонить</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
