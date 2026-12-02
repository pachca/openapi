import { useMutation } from "@pachca/app-react";
import { FormDialog, Input, NumberInput, Select, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { CATEGORIES } from "../../shared/board";

const categories = Object.entries(CATEGORIES).map(([value, { name }]) => ({ value, label: name }));

export function NewRequest({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.requests.create);
  const form = useForm({ title: "", sum: null as number | null, category: categories[0]!.value });

  return (
    <FormDialog title="Новая заявка" submit="Добавить" onSubmit={() => create({ ...form.values, sum: form.values.sum ?? 0 })} onClose={onClose}>
      <Input label="Что купить" required maxLength={120} {...form.field("title")} />
      <NumberInput label="Сумма" unit="₽" required min={1} max={1e9} {...form.field("sum")} />
      <Select label="Категория" required options={categories} {...form.field("category")} />
    </FormDialog>
  );
}
