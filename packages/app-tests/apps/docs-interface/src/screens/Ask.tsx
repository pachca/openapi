import { useState } from "react";
import { useJob } from "@pachca/app-react";
import { api } from "../../_generated/api";

export function AskScreen() {
  const ask = useJob(api.catalog.ask);
  const [text, setText] = useState("");

  return (
    <section>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Вопрос поставщику" />
      <button disabled={ask.isRunning || !text.trim()} onClick={() => ask.start({ text })}>
        {ask.isRunning ? "Отправляем…" : "Спросить"}
      </button>
      {ask.state === "pending" && <button onClick={() => ask.cancel()}>Отменить</button>}
      {ask.state === "success" && <p>Вопрос {ask.result?.number} отправлен</p>}
      {ask.error && <p>{ask.error.message}</p>}
    </section>
  );
}
