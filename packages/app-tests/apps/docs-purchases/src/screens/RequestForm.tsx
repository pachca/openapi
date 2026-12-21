import { useMutation } from "@pachca/app-react";
import { FormDialog, NumberInput, Select, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, LIMITS, type Stage } from "../../shared/board";

const categories = Object.entries(CATEGORIES).map(([value, { name }]) => ({ value, label: name }));

type Request = { _id: Id<"requests">; title: string; sum: number; category: string; comment?: string };

const valuesOf = (request?: Request) => ({
  title: request?.title ?? "",
  sum: request?.sum ?? (null as number | null),
  category: request?.category ?? categories[0]!.value,
  comment: request?.comment ?? "",
});

/** Поля заявки и отправка: для окна новой заявки и для редактирования в панели. */
export function useRequestForm(request?: Request, status?: string) {
  const create = useMutation(api.requests.create);
  const update = useMutation(api.requests.update);
  const form = useForm(valuesOf(request));
  const save = () => {
    const values = { ...form.values, sum: form.values.sum ?? 0 };
    return request ? update({ id: request._id, ...values }) : create({ ...values, status });
  };
  // Начать редактирование с того, что в заявке сейчас
  const restart = () => form.reset(valuesOf(request));
  return { form, save, restart };
}

export function RequestFields({ form }: { form: ReturnType<typeof useRequestForm>["form"] }) {
  return (
    <>
      {/* Название бывает длинным: поле растёт с текстом, чтобы его было видно целиком. Переносы строк в названии не нужны */}
      <Textarea label="Что купить" rows={1} required maxLength={LIMITS.title} {...form.field("title")} onChange={(title) => form.set("title", title.replace(/\n/g, " "))} />
      <NumberInput label="Сумма" unit="₽" required min={1} max={1e9} {...form.field("sum")} />
      <Select label="Категория" required options={categories} {...form.field("category")} />
      <Textarea label="Пояснение" maxLength={LIMITS.explanation} {...form.field("comment")} />
    </>
  );
}

/** Новая заявка в этапе `stage`, без него в первом. */
export function NewRequest({ stage, onClose }: { stage?: Stage; onClose: () => void }) {
  const { form, save } = useRequestForm(undefined, stage?.key);

  return (
    <FormDialog title={stage ? `Новая заявка в «${stage.name}»` : "Новая заявка"} submit="Добавить" onSubmit={save} onClose={onClose}>
      <RequestFields form={form} />
    </FormDialog>
  );
}
