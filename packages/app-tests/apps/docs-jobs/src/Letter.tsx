import { useState } from "react";
import { useJob } from "@pachca/app-react";
import { api } from "../_generated/api";

export function Letter() {
  const [to, setTo] = useState("");
  const letter = useJob(api.mail.send);
  return (
    <section>
      <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Кому" />
      <button disabled={!to || letter.isRunning} onClick={() => letter.start({ to, text: "Добрый день!" })}>
        {letter.isRunning ? "Отправляется…" : "Отправить"}
      </button>
      {letter.state === "pending" && <button onClick={() => letter.cancel()}>Отменить</button>}
      {letter.state === "success" && <p>Письмо отправлено, номер {letter.result?.id}</p>}
      {letter.state === "canceled" && <p>Отправка отменена</p>}
      {letter.error && <p>{letter.error.message}</p>}
    </section>
  );
}
