import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, FormDialog, Input, NumberInput, Textarea, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

/** Форма живёт в своём компоненте: useForm внутри окна, поэтому каждое открытие начинается с пустой формы. */
function NewRequest({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", days: null as number | null, reason: "" });
  return (
    <FormDialog
      title="Новая заявка"
      submit="Создать"
      onSubmit={() => add({ title: form.values.title, days: form.values.days ?? undefined, reason: form.values.reason || undefined })}
      onClose={onClose}
    >
      <Input label="Название" required maxLength={120} {...form.field("title")} />
      <NumberInput label="Когда нужно" unit="дней" min={1} {...form.field("days")} />
      <Textarea label="Зачем" hint="Руководитель увидит это в сообщении" {...form.field("reason")} />
    </FormDialog>
  );
}

/**
 * Окно с формой: новая запись или правка. Окно открыто, пока оно в разметке: кнопка ставит флаг, `onClose` его снимает.
 * `onSubmit` возвращает промис вызова: пока он идёт, кнопка занята, отказ функции встаёт строкой над кнопкой, после
 * успеха окно закрывается само. Кнопки стоят внизу справа, это место есть только у окна. В сайдбаре Пачки и на телефоне
 * окно занимает весь экран.
 */
export function FormWindow() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
        Заявка
      </Button>
      {adding && <NewRequest onClose={() => setAdding(false)} />}
    </>
  );
}
