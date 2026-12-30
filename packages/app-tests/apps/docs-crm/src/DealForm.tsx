import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, DateInput, FormDialog, Input, NumberInput, PeopleSelect, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { LIMITS } from "../shared/deals";

type Deal = { _id: Id<"deals">; company: string; contact: string; email?: string; phone?: string; sum: number; owner: string; step?: string; stepOn?: string; notes?: string };

const valuesOf = (deal?: Deal, me = "") => ({
  company: deal?.company ?? "",
  contact: deal?.contact ?? "",
  email: deal?.email ?? "",
  phone: deal?.phone ?? "",
  sum: deal?.sum ?? (null as number | null),
  owner: deal?.owner ?? me,
  step: deal?.step ?? "",
  stepOn: deal?.stepOn ?? "",
  notes: deal?.notes ?? "",
});

/** Поля сделки и отправка: для окна новой сделки и для правки в панели. */
export function useDealForm(deal?: Deal, me?: string) {
  const create = useMutation(api.deals.create);
  const update = useMutation(api.deals.update);
  const form = useForm(valuesOf(deal, me));
  const save = async () => {
    const { owner, ...values } = { ...form.values, sum: form.values.sum ?? 0 };
    if (deal) return update({ id: deal._id, ...values, owner: owner || deal.owner });
    return create({ ...values, owner: owner || undefined });
  };
  // Начать правку с того, что в сделке сейчас
  const restart = () => form.reset(valuesOf(deal));
  return { form, save, restart };
}

/** Ответственного выбирает только руководитель продаж: остальным список не нужен, сервер всё равно проверит. */
export function DealFields({ form, lead }: { form: ReturnType<typeof useDealForm>["form"]; lead: boolean }) {
  const teamResult = useQuery(api.deals.team, lead ? {} : "skip");
  if (teamResult && teamResult.isErr()) return <ErrorScreen error={teamResult.error} />;
  const team = teamResult?.value;
  return (
    <>
      {/* Название бывает длинным: поле растёт с текстом. Переносы строк в нём не нужны */}
      <Textarea label="Компания" rows={1} required maxLength={LIMITS.company} {...form.field("company")} onChange={(company) => form.set("company", company.replace(/\n/g, " "))} />
      <Input label="Контактное лицо" required maxLength={LIMITS.contact} {...form.field("contact")} />
      <Input label="Почта" type="email" maxLength={LIMITS.email} {...form.field("email")} />
      <Input label="Телефон" type="tel" maxLength={LIMITS.phone} {...form.field("phone")} />
      <NumberInput label="Сумма" unit="₽" required min={0} max={1e10} {...form.field("sum")} />
      {lead && <PeopleSelect label="Ответственный" options={team} {...form.field("owner")} />}
      <Input label="Следующий шаг" maxLength={LIMITS.step} {...form.field("step")} />
      <DateInput label="Когда" yearArrows={false} {...form.field("stepOn")} />
      <Textarea label="Заметки" maxLength={LIMITS.notes} {...form.field("notes")} />
    </>
  );
}

export function NewDeal({ me, lead, onClose }: { me: string; lead: boolean; onClose: () => void }) {
  const { form, save } = useDealForm(undefined, me);
  return (
    <FormDialog title="Новая сделка" submit="Добавить" onSubmit={save} onClose={onClose}>
      <DealFields form={form} lead={lead} />
    </FormDialog>
  );
}
