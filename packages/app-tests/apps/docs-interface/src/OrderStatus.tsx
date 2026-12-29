import { useJob, useJobStatus } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Banner, Button, Row, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function OrderStatus({ id, order }: { id: Id<"requests">; order?: Id<"_scheduled"> }) {
  const send = useJob(api.requests.order, { key: `order:${id}` });
  const status = useJobStatus(order); // номер лежит в заявке, поэтому статус виден и на другом устройстве

  if (!order) {
    return (
      <Row>
        <Button busy={send.isRunning} onClick={() => send.start({ id })}>
          Заказать
        </Button>
        {send.error && <Text tone="red">{send.error.message}</Text>}
      </Row>
    );
  }
  if (status.state === "missing") return <Text tone="muted">Статус заказа недоступен</Text>;
  if (status.error) return <Banner tone="red">{status.error.message}</Banner>;
  if (status.isRunning) return <Text tone="muted">Отправляем…</Text>;
  return status.state === "success" ? <Banner tone="green">Заказ отправлен</Banner> : null;
}
