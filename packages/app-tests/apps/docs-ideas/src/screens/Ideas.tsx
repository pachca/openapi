import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../../_generated/api";
import { MAX_LENGTH, TOPIC } from "../../shared/board";
import { errorText } from "../errors";
import { Avatar } from "../ui/Avatar";
import { Dialog, Icon, PLUS } from "../ui/Dialog";
import { useMe } from "../useMe";

export function Ideas() {
  const me = useMe();
  const [byVotes, setByVotes] = useState(false);
  const ideas = useQuery(api.ideas.list, { byVotes });
  const remove = useMutation(api.ideas.remove);
  // Голос виден сразу, сервер подтвердит его настоящим значением
  const vote = useMutation(api.ideas.vote).withOptimisticUpdate((store, { id }) => {
    const all = store.getQuery(api.ideas.list, { byVotes });
    if (all) store.setQuery(api.ideas.list, { byVotes }, all.map((x) => (x._id === id ? { ...x, voted: !x.voted, votes: x.votes + (x.voted ? -1 : 1) } : x)));
  });
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  if (me === undefined) return <main className="muted">Загрузка…</main>;

  const run = async (job: Promise<unknown>) => {
    setError("");
    try {
      await job;
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <main>
      <div className="bar">
        <div>
          <span className="chip on">{TOPIC}</span>
          <button className={byVotes ? "chip on" : "chip"} aria-pressed={byVotes} onClick={() => setByVotes(!byVotes)}>
            Сначала популярные
          </button>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon path={PLUS} /> Идея
        </button>
      </div>
      {error && <p className="err">{error}</p>}
      {ideas === undefined && <p className="empty">Загрузка…</p>}
      {ideas?.length === 0 && <p className="empty">Идей пока нет. Предложите первую</p>}
      <ul className="ideas">
        {ideas?.map((idea) => (
          <li className="idea" key={idea._id}>
            <p>{idea.text}</p>
            <footer>
              <Avatar name={idea.authorName} size={24} />
              <button className={idea.voted ? "vote on" : "vote"} aria-pressed={idea.voted} aria-label={`Голос за идею, сейчас голосов: ${idea.votes}`} onClick={() => run(vote({ id: idea._id }))}>
                👍 {idea.votes}
              </button>
            </footer>
            {(idea.author === me.id || me.isAdmin) && (
              <button className="icon" aria-label="Удалить идею" onClick={() => run(remove({ id: idea._id }))}>
                <Icon path="M6 6l12 12M18 6L6 18" size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {adding && <NewIdea onClose={() => setAdding(false)} />}
    </main>
  );
}

function NewIdea({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.ideas.add);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dialog = e.currentTarget.closest("dialog"); // пока мутация идёт, это окно могли закрыть и открыть другое
    setError("");
    setBusy(true);
    try {
      await add({ text });
      dialog?.close();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Новая идея" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="err">{error}</p>}
        <label className="field">
          <span>Что предлагаете</span>
          <textarea value={text} maxLength={MAX_LENGTH} onChange={(e) => setText(e.target.value)} required />
        </label>
        <div className="actions">
          <button className="btn primary" disabled={busy || !text.trim()}>
            Добавить
          </button>
        </div>
      </form>
    </Dialog>
  );
}
