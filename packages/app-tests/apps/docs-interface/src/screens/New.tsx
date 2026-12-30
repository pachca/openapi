import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import { Card, Form, Input, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { draft } from "../draft";

export function NewScreen() {
  const add = useMutation(api.requests.add);
  const navigate = useNavigate();
  const form = useForm({ title: draft.read() });

  useEffect(() => draft.write(form.values.title), [form.values.title]);

  // Отказ из err форма покажет строкой над кнопкой, введённое останется
  const submit = async () => {
    const idResult = await add(form.values);
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    draft.write("");
    await navigate({ to: "/requests/$id", params: { id: String(id) } });
  };

  return (
    <Card title="Новая заявка">
      <Form submit="Создать" onSubmit={submit}>
        <Input label="Что купить" required maxLength={200} {...form.field("title")} />
      </Form>
    </Card>
  );
}
