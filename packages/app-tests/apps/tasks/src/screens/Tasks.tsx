import { ErrorScreen, errorText } from "@pachca/app-react/ui";
import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";

export function TasksScreen() {
  const tasksResult = useQuery(api.tasks.list);
  const tasks = tasksResult?.isOk() ? tasksResult.value : undefined;
  const statsResult = useQuery(api.tasks.stats);
  const add = useMutation(api.tasks.add);
  const toggle = useMutation(api.tasks.toggle).withOptimisticUpdate((store, { id }) => {
    const list = store.getQuery(api.tasks.list, {});
    if (list) store.setQuery(api.tasks.list, {}, list.map((t) => (t._id === id ? { ...t, done: !t.done } : t)));
  });
  const [text, setText] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  if (tasksResult && tasksResult.isErr()) return <ErrorScreen error={tasksResult.error} />;
  if (statsResult && statsResult.isErr()) return <ErrorScreen error={statsResult.error} />;
  const stats = statsResult?.value;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const file = picker.current?.files?.[0];
      const upload = file ? await pachca.files.upload(api.tasks.uploadUrl, file, { onProgress: setProgress }) : undefined;
      if (upload && upload.isErr()) return setError(errorText(upload.error));
      const addResult = await add({ text, image: upload?.value });
      if (addResult.isErr()) return setError(errorText(addResult.error));
      setText("");
      if (picker.current) picker.current.value = "";
    } catch (err) {
      setError(errorText(err));
    } finally {
      setProgress(null);
    }
  };

  return (
    <section>
      <h1>
        Задачи {stats && <small>{stats.done} из {stats.total}</small>}
      </h1>
      <form onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Новая задача" autoComplete="off" />
        <input type="file" accept="image/*" ref={picker} />
        <button>Добавить</button>
        {progress !== null && <small> {progress}%</small>}
      </form>
      {error && <p className="err">{error}</p>}
      {tasks === undefined ? (
        <p className="muted">Загрузка…</p>
      ) : (
        <ul>
          {tasks.map((t) => (
            <li key={t._id} onClick={() => void toggle({ id: t._id }).match(() => setError(""), (e) => setError(errorText(e)))}>
              {t.done ? "✓" : "○"} {t.text}
              {t.imageUrl && <img src={t.imageUrl} alt="" style={{ display: "block", maxHeight: 80 }} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
