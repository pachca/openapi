import { useEffect, useState } from "react";
import { useAction } from "@pachca/app-react";
import { errorText } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

/** Чаты сотрудника для списка выбора, самые свежие сверху. Пока `enabled` ложно, их не читаем. */
export function useChats(enabled = true) {
  const load = useAction(api.share.chats);
  const [options, setOptions] = useState<{ value: string; label: string }[]>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    if (!enabled) return;
    load({}).match(setOptions, (error: unknown) => {
      setOptions([]);
      setFailed(errorText(error));
    });
  }, [load, enabled]);
  return { options, failed };
}
