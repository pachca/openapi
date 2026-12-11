import { useMutation } from "@pachca/app-react";
import { DateInput, FileInput, FormDialog, Input, NumberInput, Row, toast, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function NewItem({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.items.add);
  const discard = useMutation(api.items.discard);
  const form = useForm({ title: "", sum: null as number | null, dueOn: "", files: [] as File[] });

  const submit = async () => {
    const { title, sum, dueOn, files } = form.values;
    const file = files[0] && (await pachca.files.upload(api.items.upload, files[0]));
    await add({ title, sum: sum ?? 0, dueOn: dueOn || undefined, file }).catch(async (e) => {
      if (file) await discard({ file }).catch(() => {}); // запись не добавлена, файл больше не нужен
      throw e;
    });
    toast("Запись добавлена", { tone: "success" });
  };

  return (
    <FormDialog title="Новая запись" submit="Добавить" onSubmit={submit} onClose={onClose}>
      <Input label="Название" required maxLength={120} {...form.field("title")} />
      <Row align="start">
        <NumberInput label="Сумма" unit="₽" required min={0} {...form.field("sum")} />
        <DateInput label="Срок" {...form.field("dueOn")} />
      </Row>
      <FileInput label="Файл" maxSize={10 * 1024 * 1024} {...form.field("files")} />
    </FormDialog>
  );
}
