import { useRef } from "react";
import { useMutation } from "@pachca/app-react";
import { DateRangeInput, FormDialog, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

/** `onClose` получает первый день отпуска, если его добавили, пока окно было открыто. */
export function NewVacation({ onClose }: { onClose: (from?: string) => void }) {
  const add = useMutation(api.vacations.add);
  const form = useForm({ from: "", to: "" });
  const added = useRef<string>(undefined);

  const submit = async () => {
    await add(form.values);
    added.current = form.values.from;
  };

  return (
    <FormDialog title="Новый отпуск" submit="Добавить" onSubmit={submit} onClose={() => onClose(added.current)}>
      <DateRangeInput label="Первый и последний день" required min="2000-01-01" max="2099-12-31" {...form.values} onChange={form.set} />
    </FormDialog>
  );
}
