import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Button, Card, Empty, Loading, Badge } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { OrderStatus } from "../OrderStatus";

export function RequestScreen() {
  const params = useParams({ from: "/requests/$id" });
  const id = Number(params.id) as Id<"requests">;
  const valid = Number.isInteger(id); // в ссылке может быть что угодно
  const request = useQuery(api.requests.get, valid ? { id } : "skip");

  if (valid && request === undefined) return <Loading />;
  if (!request) return <Empty title="Заявки нет" action={<Button render={<Link to="/requests" />}>К заявкам</Button>} />;

  return (
    <>
      <Button variant="ghost" icon="arrow-left" render={<Link to="/requests" />}>
        К заявкам
      </Button>
      <Card title={request.title} actions={<Badge tone={request.done ? "green" : "blue"}>{request.done ? "Куплено" : "В работе"}</Badge>}>
        <OrderStatus id={request._id} order={request.order} />
      </Card>
    </>
  );
}
