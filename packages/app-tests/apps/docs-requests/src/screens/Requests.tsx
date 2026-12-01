import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { period } from "../../shared/dates";
import { KINDS, STATUSES } from "../../shared/kinds";
import { errorText } from "../errors";

export function RequestsScreen() {
  const requests = useQuery(api.requests.mine);
  const approvers = useQuery(api.approvers.list);
  const cancel = useMutation(api.requests.cancel);
  const resend = useMutation(api.requests.resend);
  const [error, setError] = useState("");

  const run = async (job: Promise<unknown>) => {
    setError("");
    try {
      await job;
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (requests === undefined) return <p className="muted">Загрузка…</p>;
  if (requests.length === 0) {
    return (
      <p>
        Заявок пока нет. <Link to="/new">Подать первую</Link>
      </p>
    );
  }

  return (
    <section>
      <h1>Мои заявки</h1>
      {error && <p className="err">{error}</p>}
      <ul>
        {requests.map((r) => (
          <li key={r._id}>
            <b>{KINDS[r.kind]}</b> {period(r.startsOn, r.endsOn)}
            <div className="muted">
              {STATUSES[r.status]}. Согласует: {approvers?.find((a) => a.userId === r.approver)?.name ?? "сотрудник не из списка"}
            </div>
            {r.status === "new" && r.undelivered && (
              <p className="err">
                Бот не смог написать согласующему <button onClick={() => run(resend({ id: r._id }))}>Отправить ещё раз</button>
              </p>
            )}
            {(r.status === "new" || r.status === "approved") && <button onClick={() => run(cancel({ id: r._id }))}>Отозвать</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
