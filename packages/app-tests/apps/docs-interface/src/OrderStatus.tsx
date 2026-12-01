import { useState } from "react";
import { useJobStatus, useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function OrderStatus({ id, order }: { id: Id<"requests">; order?: Id<"_scheduled"> }) {
  const send = useMutation(api.requests.order);
  const status = useJobStatus(order);
  const [error, setError] = useState("");

  if (!order) {
    return (
      <p>
        <button onClick={() => send({ id }).catch((e) => setError(errorText(e)))}>Заказать</button> {error}
      </p>
    );
  }
  if (status.error) return <p>{status.error.message}</p>;
  if (status.isRunning) return <p>Отправляем…</p>;
  return status.state === "success" ? <p>Заказ отправлен</p> : null;
}
