import { useJob, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function MigrationButton() {
  const done = useQuery(api.migrations.done);
  const fill = useJob(api.migrations.fillPriority);
  if (done === undefined || done === null) return null; // загрузка или не администратор
  if (done) return <p>Данные перенесены</p>;
  return (
    <>
      <button disabled={fill.isRunning} onClick={() => fill.start()}>
        {fill.isRunning ? "Переносим…" : "Перенести данные"}
      </button>
      {fill.error && <p>{fill.error.message}</p>}
    </>
  );
}
