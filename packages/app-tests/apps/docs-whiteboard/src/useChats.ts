import { useEffect, useState } from "react";
import { useAction } from "@pachca/app-react";
import { errorText } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

/** Чаты сотрудника для списка выбора, самые свежие сверху. */
export function useChats() {
  const load = useAction(api.share.chats);
  const [options, setOptions] = useState<{ value: string; label: string }[]>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    load({}).then(setOptions, (error: unknown) => {
      setOptions([]);
      setFailed(errorText(error));
    });
  }, [load]);
  return { options, failed };
}
