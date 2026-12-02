import { useMutation } from "@pachca/app-react";
import { DateInput, FormDialog, Input, Textarea, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { addDays, today } from "../../shared/dates";

export function NewPoll({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.polls.create);
  const form = useForm({ question: "", options: "", closesOn: addDays(today(), 4) });

  return (
    <FormDialog title="Новый вопрос" submit="Задать вопрос" onSubmit={() => create({ ...form.values, options: form.values.options.split("\n") })} onClose={onClose}>
      <Input label="Вопрос" required maxLength={200} {...form.field("question")} />
      <Textarea label="Варианты" hint="Каждый с новой строки" required {...form.field("options")} />
      <DateInput label="Последний день" required min={today()} max={addDays(today(), 365)} {...form.field("closesOn")} />
    </FormDialog>
  );
}
