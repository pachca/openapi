import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

export function App() {
  const me = useQuery(api.members.me);
  // "skip": пока роль неизвестна или её нет, запрос руководителя не отправляется
  const waiting = useQuery(api.requests.waiting, me?.role === "manager" ? {} : "skip");
  const mine = useQuery(api.requests.list);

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
