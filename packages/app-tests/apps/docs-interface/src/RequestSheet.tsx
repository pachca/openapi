import { useNavigate, useParams } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Badge, Empty, Facts, Loading, Sheet } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { OrderStatus } from "./OrderStatus";

/** Заявка в панели поверх списка. Адрес у неё свой, поэтому по ссылке из чата откроются и список, и панель. */
export function RequestSheet() {
  const params = useParams({ from: "/requests/$id" });
  const navigate = useNavigate();
  const id = Number(params.id) as Id<"requests">;
  const valid = Number.isInteger(id); // в ссылке может быть что угодно
  const requestResult = useQuery(api.requests.get, valid ? { id } : "skip");
  if (requestResult && requestResult.isErr()) return <ErrorScreen error={requestResult.error} />;
  const request = requestResult?.value;
  const loading = valid && request === undefined;

  return (
    <Sheet
      title="Заявка"
      heading={request?.title}
      actions={request && <OrderStatus id={request._id} order={request.order} />}
      onClose={() => navigate({ to: "/requests" })}
    >
      {loading && <Loading />}
      {!loading && !request && <Empty title="Заявки нет" description="Возможно, её удалили" />}
      {request && (
        <Facts items={[{ label: "Статус", icon: "circle-check", value: <Badge tone={request.done ? "green" : "blue"}>{request.done ? "Куплено" : "В работе"}</Badge> }]} />
      )}
    </Sheet>
  );
}
