import { useState } from "react";
import { useAction, useJob } from "@pachca/app-react";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function Contacts() {
  const search = useAction(api.crm.search);
  const deal = useJob(api.crm.addDeal);
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState("");

  const find = async () => {
    setError("");
    try {
      setFound(await search({ text }));
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <section>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Имя контакта" />
      <button disabled={!text} onClick={find}>
        Найти
      </button>
      <ul>
        {found.map((c) => (
          <li key={c.id}>
            {c.name}{" "}
            <button disabled={deal.isRunning} onClick={() => deal.start({ contact: c.id, title: "Новая сделка" })}>
              Создать сделку
            </button>
          </li>
        ))}
      </ul>
      {deal.state === "success" && <p>Сделка создана, номер {deal.result?.id}</p>}
      <p>{error || deal.error?.message}</p>
    </section>
  );
}
