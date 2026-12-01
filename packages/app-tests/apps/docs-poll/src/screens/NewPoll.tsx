import { useState, type FormEvent } from "react";
import { useMutation } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { addDays, today } from "../../shared/dates";
import { errorText } from "../errors";
import { Dialog } from "../ui/Dialog";

export function NewPoll({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.polls.create);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState("");
  const [closesOn, setClosesOn] = useState(addDays(today(), 4));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dialog = e.currentTarget.closest("dialog"); // пока мутация идёт, это окно могли закрыть и открыть другое
    setError("");
    setBusy(true);
    try {
      await create({ question, options: options.split("\n"), closesOn });
      dialog?.close();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Новый вопрос" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="err">{error}</p>}
        <label className="field">
          <span>Вопрос</span>
          <input value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} required />
        </label>
        <label className="field">
          <span>Варианты, каждый с новой строки</span>
          <textarea value={options} onChange={(e) => setOptions(e.target.value)} required />
        </label>
        <label className="field">
          <span>Последний день</span>
          <input type="date" value={closesOn} min={today()} onChange={(e) => setClosesOn(e.target.value)} required />
        </label>
        <div className="actions">
          <button className="btn primary" disabled={busy}>
            Задать вопрос
          </button>
        </div>
      </form>
    </Dialog>
  );
}
