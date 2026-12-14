import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Button, Card, Empty, Loading, Badge, Page } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { OrderStatus } from "../OrderStatus";

export function RequestScreen() {
  const params = useParams({ from: "/requests/$id" });
  const id = Number(params.id) as Id<"requests">;
  const valid = Number.isInteger(id); // в ссылке может быть что угодно
  const request = useQuery(api.requests.get, valid ? { id } : "skip");

  if (valid && request === undefined) return <Loading />;
  if (!request) return <Empty title="Заявки нет" actions={<Button render={<Link to="/requests" />}>К заявкам</Button>} />;

  // Экран одной записи: заголовок со стрелкой «Назад» встаёт в шапку приложения вместо вкладок
  return (
    <Page width="narrow" title={request.title} back={<Link to="/requests" />}>
      <Card title="Заказ" actions={<Badge tone={request.done ? "green" : "blue"}>{request.done ? "Куплено" : "В работе"}</Badge>}>
        <OrderStatus id={request._id} order={request.order} />
      </Card>
    </Page>
  );
}
