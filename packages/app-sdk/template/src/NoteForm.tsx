import { useMutation } from "@pachca/app-react";
import { FormDialog, Textarea, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

/** Окно новой заметки. Пока функция работает, кнопка занята, отказ встаёт над ней, после успеха окно закрывается само. */
export function NoteForm({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.notes.add);
  const form = useForm({ text: "" });
  return (
    <FormDialog title="Новая заметка" submit="Добавить" onSubmit={() => add(form.values)} onClose={onClose}>
      <Textarea label="Текст" required maxLength={200} {...form.field("text")} />
    </FormDialog>
  );
}
