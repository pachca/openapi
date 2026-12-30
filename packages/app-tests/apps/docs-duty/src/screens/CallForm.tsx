import { useMutation } from "@pachca/app-react";
import { FormDialog, Textarea, toast, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";

type Props = { team: Id<"teams">; duty: { name: string; backupName?: string }; onClose: () => void };

/** Короткая форма вызова: что случилось. Остальное (кто зовёт, кого и когда передать резерву) знает сервер. */
export function CallForm({ team, duty, onClose }: Props) {
  const call = useMutation(api.calls.call);
  const form = useForm({ reason: "" });
  const backup = duty.backupName ? `Если не ответит за 15 минут, бот позовёт резервного: ${duty.backupName}.` : "Резервного на сегодня нет.";
  return (
    <FormDialog
      title="Позвать дежурного"
      submit="Позвать"
      onSubmit={async () => {
        const callResult = await call({ team, reason: form.values.reason });
        if (callResult.isErr()) return callResult;
        toast(`${duty.name} получит сообщение от бота`, { tone: "success" });
      }}
      onClose={onClose}
    >
      <Textarea label="Что случилось" required maxLength={500} rows={3} hint={`${duty.name} получит личное сообщение от бота с кнопкой «Беру». ${backup}`} {...form.field("reason")} />
    </FormDialog>
  );
}
