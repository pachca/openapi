import { useEffect } from "react";
import { useAction, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";

/** Кто открыл приложение. При открытии просит сервер обновить имя сотрудника. */
export function useMe() {
  const hello = useAction(api.people.hello);
  useEffect(() => {
    void hello({}).unwrapOr(null); // имя останется прежним, приложение работает и без него
  }, [hello]);
  return useQuery(api.people.me);
}
