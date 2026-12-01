import { useState, type FormEvent } from "react";
import { useAction } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { errorText } from "../errors";

type Item = { id: string; name: string };

export function SearchScreen() {
  const search = useAction(api.catalog.search);
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setItems(await search({ text }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Название товара" />
      <button disabled={busy || !text.trim()}>{busy ? "Ищем…" : "Найти"}</button>
      {error && <p>{error}</p>}
      {items?.length === 0 && <p>Ничего не нашлось</p>}
      <ul>{items?.map((item) => <li key={item.id}>{item.name}</li>)}</ul>
    </form>
  );
}
