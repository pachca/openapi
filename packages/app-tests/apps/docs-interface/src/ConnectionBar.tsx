import { useEffect, useState } from "react";
import type { ConnectionStatus } from "@pachca/app-sdk";
import { api } from "../_generated/api";

export function ConnectionBar() {
  const [status, setStatus] = useState<ConnectionStatus>("live");
  useEffect(() => pachca.subscribe(api.requests.list, {}, () => {}, { onStatus: setStatus }), []);

  if (status === "reconnecting") return <p className="muted">Соединяемся…</p>;
  if (status === "outdated") return <p>Вышла новая версия. Скопируйте несохранённое и перезагрузите приложение</p>;
  return null;
}
