import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { errorText } from "../errors";
import { draft } from "../draft";

export function NewScreen() {
  const add = useMutation(api.requests.add);
  const navigate = useNavigate();
  const [title, setTitle] = useState(() => draft.read());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => draft.write(title), [title]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = await add({ title });
      draft.write("");
      await navigate({ to: "/requests/$id", params: { id: String(id) } });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Что купить" />
      <button disabled={busy || !title.trim()}>{busy ? "Сохраняем…" : "Создать"}</button>
      {error && <p>{error}</p>}
    </form>
  );
}
