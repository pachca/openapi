import { useState, type FormEvent } from "react";
import { useAction, useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { period } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";
import { errorText } from "../errors";

type Found = { userId: string; name: string; title: string };

export function SettingsScreen() {
  const approvers = useQuery(api.approvers.list);
  const digest = useQuery(api.digest.status);
  const waiting = useQuery(api.requests.waiting);
  const search = useAction(api.approvers.search);
  const add = useAction(api.approvers.add);
  const remove = useMutation(api.approvers.remove);
  const reassign = useMutation(api.requests.reassign);
  const toggle = useMutation(api.digest.toggle);
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [error, setError] = useState("");

  const run = async (job: () => Promise<unknown>) => {
    setError("");
    try {
      await job();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const find = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => setFound(await search({ text })));
  };

  if (approvers === undefined || digest === undefined || waiting === undefined) return <p className="muted">Загрузка…</p>;

  return (
    <section>
      <h1>Настройки</h1>
      {error && <p className="err">{error}</p>}
      <h2>Кто согласует</h2>
      <ul>
        {approvers.map((a) => (
          <li key={a._id}>
            {a.name} <button onClick={() => run(() => remove({ id: a._id }))}>Убрать</button>
          </li>
        ))}
      </ul>
      <form onSubmit={find}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Имя, фамилия или отдел" />
        <button disabled={!text.trim()}>Найти</button>
      </form>
      <ul>
        {found.map((u) => (
          <li key={u.userId}>
            {u.name} <span className="muted">{u.title}</span> <button onClick={() => run(() => add({ userId: u.userId }))}>Добавить</button>
          </li>
        ))}
      </ul>
      <h2>Ждут решения</h2>
      {waiting.length === 0 && <p className="muted">Заявок нет</p>}
      <ul>
        {waiting.map((r) => (
          <li key={r._id}>
            {r.authorName ?? "Сотрудник"}: {KINDS[r.kind]}, {period(r.startsOn, r.endsOn)}
            <select
              value={approvers.some((a) => a.userId === r.approver) ? r.approver : ""}
              onChange={(e) => run(() => reassign({ id: r._id, approver: e.target.value }))}
            >
              <option value="" disabled>
                Выберите согласующего
              </option>
              {approvers
                .filter((a) => a.userId !== r.author)
                .map((a) => (
                  <option key={a._id} value={a.userId}>
                    {a.name}
                  </option>
                ))}
            </select>
          </li>
        ))}
      </ul>
      <h2>Утренняя сводка</h2>
      <label className="row">
        <input type="checkbox" checked={digest.on} onChange={(e) => run(() => toggle({ on: e.target.checked }))} />
        По будням в 10:00 бот напоминает согласующим о заявках без решения
      </label>
    </section>
  );
}
