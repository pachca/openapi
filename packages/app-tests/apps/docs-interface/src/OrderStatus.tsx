import { useJobStatus, useQuery, useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Banner, Button, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function OrderStatus({ id, order }: { id: Id<"requests">; order?: string }) {
  const send = useMutation(api.requests.order);
  const run = useQuery(api.requests.run, order ? { schedule: order, id } : "skip");
  const status = useJobStatus(run ?? undefined);

  // Отказ мутации кнопка покажет уведомлением сама
  if (!order) return <Button onClick={() => send({ id })}>Заказать</Button>;
  if (status.error) return <Banner tone="red">{status.error.message}</Banner>;
  if (status.isRunning) return <Text tone="muted">Отправляем…</Text>;
  return status.state === "success" ? <Banner tone="green">Заказ отправлен</Banner> : null;
}
