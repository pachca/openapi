import { useRef } from "react";
import { useMutation } from "@pachca/app-react";
import { DateRangeInput, FormDialog, Select, Textarea, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { KINDS } from "../../shared/kinds";

const kinds = Object.entries(KINDS).map(([value, { name }]) => ({ value, label: name }));

/** Значения полей: пустые для новой записи, из записи при редактировании. */
export const valuesOf = (vacation?: { kind?: string; from: string; to: string; comment?: string }) => ({
  kind: vacation?.kind ?? "vacation",
  from: vacation?.from ?? "",
  to: vacation?.to ?? "",
  comment: vacation?.comment ?? "",
});

/** Поля записи: для окна новой и для редактирования в панели. */
export function VacationFields({ form }: { form: ReturnType<typeof useForm<ReturnType<typeof valuesOf>>> }) {
  return (
    <>
      <Select label="Что это" required options={kinds} {...form.field("kind")} />
      <DateRangeInput label="Первый и последний день" required min="2000-01-01" max="2099-12-31" value={{ from: form.values.from, to: form.values.to }} onChange={form.set} />
      <Textarea label="Комментарий" rows={2} maxLength={500} hint="Увидят в статусе и когда напишут вам, пока вас нет" {...form.field("comment")} />
    </>
  );
}

/** `onClose` получает первый день, если запись добавили, пока окно было открыто. */
export function NewVacation({ onClose }: { onClose: (from?: string) => void }) {
  const add = useMutation(api.vacations.add);
  const form = useForm(valuesOf());
  const added = useRef<string>(undefined);

  const submit = async () => {
    await add({ ...form.values, offset: new Date().getTimezoneOffset() });
    added.current = form.values.from;
  };

  return (
    <FormDialog title="Новое отсутствие" submit="Добавить" onSubmit={submit} onClose={() => onClose(added.current)}>
      <VacationFields form={form} />
    </FormDialog>
  );
}
