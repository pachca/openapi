import { useState, type FormEvent } from "react";
import { useMutation } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { CATEGORIES } from "../../shared/board";
import { errorText } from "../errors";
import { Dialog } from "../ui/Dialog";

export function NewRequest({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.requests.create);
  const [form, setForm] = useState({ title: "", sum: "", category: Object.keys(CATEGORIES)[0]! });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dialog = e.currentTarget.closest("dialog"); // пока мутация идёт, это окно могли закрыть и открыть другое
    setError("");
    setBusy(true);
    try {
      await create({ title: form.title, sum: Number(form.sum), category: form.category });
      dialog?.close();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Новая заявка" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="err">{error}</p>}
        <label className="field">
          <span>Что купить</span>
          <input value={form.title} onChange={set("title")} maxLength={120} required />
        </label>
        <label className="field">
          <span>Сумма, ₽</span>
          <input type="number" min={1} step={1} value={form.sum} onChange={set("sum")} required />
        </label>
        <label className="field">
          <span>Категория</span>
          <select value={form.category} onChange={set("category")}>
            {Object.entries(CATEGORIES).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button className="btn primary" disabled={busy}>
            Добавить
          </button>
        </div>
      </form>
    </Dialog>
  );
}
