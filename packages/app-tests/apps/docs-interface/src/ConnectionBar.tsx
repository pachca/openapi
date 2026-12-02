import { useEffect, useState } from "react";
import type { ConnectionStatus } from "@pachca/app-sdk";
import { Banner } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function ConnectionBar() {
  const [status, setStatus] = useState<ConnectionStatus>("live");
  useEffect(() => pachca.subscribe(api.requests.list, {}, () => {}, { onStatus: setStatus }), []);

  if (status === "reconnecting") return <Banner>Соединяемся…</Banner>;
  if (status === "outdated") return <Banner tone="yellow">Вышла новая версия. Скопируйте несохранённое и перезагрузите приложение</Banner>;
  return null;
}
