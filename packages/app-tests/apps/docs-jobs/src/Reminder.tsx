import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function Reminder() {
  const add = useMutation(api.reminders.add);
  const reminders = useQuery(api.reminders.list);
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [error, setError] = useState("");
  const save = async () => {
    setError("");
    try {
      await add({ text, at: new Date(when).getTime() });
      setText("");
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <section>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="О чём напомнить" />
      <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      <button disabled={!text || !when} onClick={save}>
        Напомнить
      </button>
      {error && <p>{error}</p>}
      <ul>
        {reminders?.map((r) => (
          <li key={r._id}>
            {new Date(r.at).toLocaleString("ru")}: {r.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
