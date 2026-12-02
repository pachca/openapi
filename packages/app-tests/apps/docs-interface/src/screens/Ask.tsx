import { useJob } from "@pachca/app-react";
import { Banner, Button, Card, Form, Input, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function AskScreen() {
  const ask = useJob(api.catalog.ask);
  const form = useForm({ text: "" });

  return (
    <Card title="Вопрос поставщику">
      <Form
        submit="Спросить"
        disabled={ask.isRunning}
        onSubmit={() => ask.start(form.values)}
        actions={ask.state === "pending" && <Button onClick={() => ask.cancel()}>Отменить</Button>}
      >
        <Input label="Вопрос" required {...form.field("text")} />
      </Form>
      {ask.state === "success" && <Banner tone="green">Вопрос {ask.result?.number} отправлен</Banner>}
      {ask.error && <Banner tone="red">{ask.error.message}</Banner>}
    </Card>
  );
}
