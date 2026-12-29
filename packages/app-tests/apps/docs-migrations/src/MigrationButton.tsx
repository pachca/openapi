import { Button, ErrorScreen } from "@pachca/app-react/ui";
import { useJob, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function MigrationButton() {
  const doneResult = useQuery(api.migrations.done);
  const fill = useJob(api.migrations.fillPriority);
  if (doneResult && doneResult.isErr()) return <ErrorScreen error={doneResult.error} />;
  const done = doneResult?.value;
  if (done === undefined || done === null) return null; // загрузка или не администратор
  if (done) return <p>Данные перенесены</p>;
  return (
    <>
      <Button disabled={fill.isRunning} onClick={() => fill.start()}>
        {fill.isRunning ? "Переносим…" : "Перенести данные"}
      </Button>
      {fill.error && <p>{fill.error.message}</p>}
    </>
  );
}
