import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { daysIn, period } from "../../shared/dates";
import { KINDS, STATUSES } from "../../shared/kinds";
import { errorText } from "../errors";
import { ICONS, TONES } from "../looks";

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
      <p className="empty">
        Заявок пока нет. <Link to="/new">Подать первую</Link>
      </p>
    );
  }

  return (
    <section>
      {error && <p className="err">{error}</p>}
      <ul className="list">
        {requests.map((r) => (
          <li key={r._id}>
            <span className="kind">{ICONS[r.kind]}</span>
            <div className="grow">
              <b>{KINDS[r.kind]}</b> <span className={`tag ${TONES[r.status] ?? ""}`}>{STATUSES[r.status]}</span>
              <p>
                {period(r.startsOn, r.endsOn)}, дней: {daysIn(r.startsOn, r.endsOn)}
              </p>
              <p className="muted small">Согласует {approvers?.find((a) => a.userId === r.approver)?.name ?? "сотрудник не из списка"}</p>
              {r.status === "new" && r.undelivered && <p className="err">Бот не смог написать согласующему</p>}
            </div>
            <div className="buttons">
              {r.status === "new" && r.undelivered && (
                <button className="btn" onClick={() => run(resend({ id: r._id }))}>
                  Отправить ещё раз
                </button>
              )}
              {(r.status === "new" || r.status === "approved") && (
                <button className="btn" onClick={() => run(cancel({ id: r._id }))}>
                  Отозвать
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
