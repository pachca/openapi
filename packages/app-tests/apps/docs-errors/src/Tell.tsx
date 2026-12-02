import { useState } from "react";
import { useJobStatus, useMutation, type JobId } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Button, Stack, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Tell({ id }: { id: Id<"bookings"> }) {
  const send = useMutation(api.announce.send);
  const [job, setJob] = useState<JobId>();
  const status = useJobStatus(job);

  // Отказ мутации покажет кнопка, ошибку задания экран показывает сам
  return (
    <Stack gap={8}>
      <Button busy={status.isRunning} onClick={async () => setJob(await send({ id }))}>
        Прислать мне бронь
      </Button>
      {status.error && <Text tone="red">{status.error.message}</Text>}
    </Stack>
  );
}
