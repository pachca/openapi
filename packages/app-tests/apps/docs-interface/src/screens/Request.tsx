import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { OrderStatus } from "../OrderStatus";

export function RequestScreen() {
  const params = useParams({ from: "/requests/$id" });
  const id = Number(params.id) as Id<"requests">;
  const valid = Number.isInteger(id); // в ссылке может быть что угодно
  const request = useQuery(api.requests.get, valid ? { id } : "skip");

  if (valid && request === undefined) return <p className="muted">Загрузка…</p>;
  if (!request) return <p>Заявки нет. <Link to="/">К списку</Link></p>;

  return (
    <section>
      <h1>{request.title}</h1>
      <p>{request.done ? "Куплено" : "В работе"}</p>
      <OrderStatus id={request._id} order={request.order} />
    </section>
  );
}
