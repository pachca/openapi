import { useState } from "react";
import { useJobStatus, useQuery, useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Button, Stack, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Tell({ id }: { id: Id<"bookings"> }) {
  const send = useMutation(api.announce.send);
  const [job, setJob] = useState<string>();
  const runResult = useQuery(api.announce.run, job ? { schedule: job } : "skip");
  const run = runResult?.isOk() ? runResult.value : undefined;
  const status = useJobStatus(run ?? undefined);

  // Отказ мутации покажет кнопка, ошибку задания экран показывает сам
  if (runResult && runResult.isErr()) return <ErrorScreen error={runResult.error} />;
  return (
    <Stack gap={8}>
      <Button busy={status.isRunning} onClick={() => send({ id }).map(setJob)}>
        Прислать мне бронь
      </Button>
      {status.error && <Text tone="red">{status.error.message}</Text>}
    </Stack>
  );
}
