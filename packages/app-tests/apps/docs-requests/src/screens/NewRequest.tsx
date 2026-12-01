import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { today } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";
import { errorText } from "../errors";

export function NewRequestScreen() {
  const me = useQuery(api.approvers.me);
  const approvers = useQuery(api.approvers.list);
  const create = useMutation(api.requests.create);
  const navigate = useNavigate();
  const [form, setForm] = useState({ kind: "vacation", startsOn: today(), endsOn: today(), approver: "", comment: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await create({ ...form, comment: form.comment || undefined });
      await navigate({ to: "/" });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (me === undefined || approvers === undefined) return <p className="muted">Загрузка…</p>;
  const others = approvers.filter((a) => a.userId !== me.id);

  return (
    <form onSubmit={submit}>
      <h1>Новая заявка</h1>
      <label>
        Тип
        <select value={form.kind} onChange={set("kind")}>
          {Object.entries(KINDS).map(([kind, title]) => (
            <option key={kind} value={kind}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <label>
        С какого дня
        <input type="date" value={form.startsOn} min={today()} onChange={set("startsOn")} required />
      </label>
      <label>
        По какой день
        <input type="date" value={form.endsOn} min={form.startsOn} onChange={set("endsOn")} required />
      </label>
      <label>
        Кто согласует
        <select value={form.approver} onChange={set("approver")} required>
          <option value="">Выберите сотрудника</option>
          {others.map((a) => (
            <option key={a._id} value={a.userId}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      {others.length === 0 && <p className="muted">Согласующих добавляет администратор пространства в разделе «Настройки»</p>}
      <label>
        Комментарий
        <textarea value={form.comment} maxLength={500} onChange={set("comment")} />
      </label>
      {error && <p className="err">{error}</p>}
      <button disabled={busy || !form.approver}>Отправить на согласование</button>
    </form>
  );
}
