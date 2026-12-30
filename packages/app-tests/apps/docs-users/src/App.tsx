import { ErrorScreen } from "@pachca/app-react/ui";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function App() {
  const meResult = useQuery(api.members.me);
  const me = meResult?.isOk() ? meResult.value : undefined;
  // "skip": пока роль неизвестна или её нет, запрос руководителя не отправляется
  const waitingResult = useQuery(api.requests.waiting, me?.role === "manager" ? {} : "skip");
  const mineResult = useQuery(api.requests.list);

  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (waitingResult && waitingResult.isErr()) return <ErrorScreen error={waitingResult.error} />;
  const waiting = waitingResult?.value;
  if (mineResult && mineResult.isErr()) return <ErrorScreen error={mineResult.error} />;
  const mine = mineResult?.value;
  return (
    <>
      <h1>Мои заявки</h1>
      <ul>{mine?.map((request) => <li key={request._id}>{request.text}</li>)}</ul>
      {waiting && (
        <>
          <h2>Ждут согласования</h2>
          <ul>{waiting.map((request) => <li key={request._id}>{request.text}</li>)}</ul>
        </>
      )}
    </>
  );
}
