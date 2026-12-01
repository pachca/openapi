import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { errorText } from "../errors";

export function TasksScreen() {
  const tasks = useQuery(api.tasks.list);
  const add = useMutation(api.tasks.add);
  const toggle = useMutation(api.tasks.toggle);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const attempt = async (call: () => Promise<unknown>) => {
    setError("");
    try {
      await call();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await attempt(() => add({ text }))) setText("");
  };

  return (
    <section>
      <form className="add" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Новое дело" autoComplete="off" />
        <button className="btn primary" disabled={!text.trim()}>Добавить</button>
      </form>
      {error && <p className="err">{error}</p>}
      {tasks === undefined ? (
        <p className="muted">Загрузка…</p>
      ) : (
        <ul className="list">
          {tasks.map((t) => (
            <li key={t._id}>
              <label className="check">
                <input type="checkbox" checked={t.done} onChange={() => void attempt(() => toggle({ id: t._id }))} /> {t.text}
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
