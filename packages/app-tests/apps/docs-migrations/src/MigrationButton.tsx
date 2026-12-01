import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function MigrationButton() {
  const done = useQuery(api.migrations.done);
  const start = useMutation(api.migrations.start);
  if (done === undefined || done === null) return null; // загрузка или не администратор
  return done ? <p>Данные перенесены</p> : <button onClick={() => start()}>Перенести данные</button>;
}
