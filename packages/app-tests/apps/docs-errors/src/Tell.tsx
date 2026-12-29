import { useState } from "react";
import { useQuery, useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Button, Stack, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Tell({ id }: { id: Id<"bookings"> }) {
  const send = useMutation(api.announce.send);
  const [job, setJob] = useState<string>();
  const runResult = useQuery(api.announce.run, job ? { schedule: job } : "skip");
  const run = runResult?.isOk() ? runResult.value : undefined;

  // Отказ мутации покажет кнопка, отказ задания экран показывает сам
  if (runResult && runResult.isErr()) return <ErrorScreen error={runResult.error} />;
  return (
    <Stack gap={8}>
      <Button busy={run?.state === "pending" || run?.state === "running"} onClick={() => send({ id }).map(setJob)}>
        Прислать мне бронь
      </Button>
      {run?.state === "failed" && <Text tone="red">{run.errorCode === "send_failed" ? "Не удалось написать сообщение" : "Сообщение не отправилось, повторите позже"}</Text>}
    </Stack>
  );
}
