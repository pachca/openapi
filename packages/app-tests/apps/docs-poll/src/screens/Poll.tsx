import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { today, until } from "../../shared/dates";
import { errorText } from "../errors";
import { Avatar } from "../ui/Avatar";
import { Icon, PLUS } from "../ui/Dialog";
import { useMe } from "../useMe";
import { NewPoll } from "./NewPoll";

const COUNT = ["", "Один коллега ещё не ответил", "Двое коллег ещё не ответили", "Трое коллег ещё не ответили", "Четверо коллег ещё не ответили"];

export function Poll() {
  const me = useMe();
  const poll = useQuery(api.polls.current);
  const vote = useMutation(api.polls.vote);
  const remind = useMutation(api.polls.remind);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  if (me === undefined || poll === undefined) return <main className="muted">Загрузка…</main>;

  const run = async (job: Promise<unknown>) => {
    setError("");
    try {
      await job;
    } catch (e) {
      setError(errorText(e));
    }
  };
  const closed = poll !== null && poll.closesOn < today();

  return (
    <main>
      <div className="bar">
        <div>{poll && <span className="chip on">{closed ? "Опрос завершён" : `Опрос открыт ${until(poll.closesOn, today())}`}</span>}</div>
        {me.isAdmin && (
          <button className="btn primary" onClick={() => setAdding(true)}>
            <Icon path={PLUS} /> Вопрос
          </button>
        )}
      </div>
      {error && <p className="err">{error}</p>}
      {poll === null ? (
        <p className="empty">Опросов пока нет</p>
      ) : (
        <div className="poll">
          <section className="panel">
            <h1>{poll.question}</h1>
            <p className="muted small">Можно выбрать один вариант</p>
            <div className="options">
              {poll.options.map((option) => (
                <Option key={option.id} option={option} total={poll.total} disabled={closed} onVote={(id) => run(vote({ option: id }))} />
              ))}
            </div>
          </section>
          <section className="panel side">
            <p className="muted small">Участие</p>
            <p className="count">
              {poll.total} из {poll.total + poll.waiting}
            </p>
            <div className="meter">
              <i style={{ width: `${(poll.total / Math.max(1, poll.total + poll.waiting)) * 100}%` }} />
            </div>
            <p className="muted small">{poll.waiting === 0 ? "Ответили все" : (COUNT[poll.waiting] ?? `Ещё не ответили: ${poll.waiting}`)}</p>
            {poll.canRemind && poll.waiting > 0 && !closed && (
              <button className="btn wide" disabled={poll.remindedOn === today()} onClick={() => run(remind({ id: poll.id }))}>
                {poll.remindedOn === today() ? "Сегодня напомнили" : "Напомнить"}
              </button>
            )}
          </section>
        </div>
      )}
      {adding && <NewPoll onClose={() => setAdding(false)} />}
    </main>
  );
}

type OptionProps = {
  option: { id: Id<"options">; label: string; votes: number; voters: string[]; mine: boolean };
  total: number;
  disabled: boolean;
  onVote: (id: Id<"options">) => void;
};

function Option({ option, total, disabled, onVote }: OptionProps) {
  const percent = total ? Math.round((option.votes / total) * 100) : 0;
  return (
    <button className={option.mine ? "option mine" : "option"} aria-pressed={option.mine} disabled={disabled} onClick={() => onVote(option.id)}>
      <i style={{ width: `${percent}%` }} />
      <span className="mark">{option.mine && <Icon path="M5 12l5 5 9-10" size={13} />}</span>
      <span className="label">
        {option.label}
        {option.mine && <small>Ваш голос</small>}
      </span>
      <span className="avatars">
        {option.voters.map((name, i) => (
          <Avatar key={i} name={name} />
        ))}
      </span>
      <span className="percent">{percent}%</span>
    </button>
  );
}
