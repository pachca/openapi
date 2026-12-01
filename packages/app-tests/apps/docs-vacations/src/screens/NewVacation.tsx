import { useState, type FormEvent } from "react";
import { useMutation } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { errorText } from "../errors";
import { Dialog } from "../ui/Dialog";

export function NewVacation({ onClose, onAdded }: { onClose: () => void; onAdded: (from: string) => void }) {
  const add = useMutation(api.vacations.add);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dialog = e.currentTarget.closest("dialog"); // пока мутация идёт, это окно могли закрыть и открыть другое
    setError("");
    setBusy(true);
    try {
      await add({ from, to });
      if (dialog?.open) onAdded(from);
      dialog?.close();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Новый отпуск" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="err">{error}</p>}
        <label className="field">
          <span>Первый день</span>
          <input type="date" value={from} min="2000-01-01" max="2099-12-31" onChange={(e) => setFrom(e.target.value)} required />
        </label>
        <label className="field">
          <span>Последний день</span>
          <input type="date" value={to} min={from || "2000-01-01"} max="2099-12-31" onChange={(e) => setTo(e.target.value)} required />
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
