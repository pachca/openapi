import { useJob } from "@pachca/app-react";
import { Banner, Button, Card, Form, Input, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Letter() {
  const form = useForm({ to: "" });
  const letter = useJob(api.mail.send);
  return (
    <Card title="Письмо">
      <Form
        submit="Отправить"
        disabled={letter.isRunning}
        onSubmit={() => letter.start({ to: form.values.to, text: "Добрый день!" })}
        actions={letter.state === "pending" && <Button onClick={() => letter.cancel()}>Отменить</Button>}
      >
        <Input label="Кому" type="email" required {...form.field("to")} />
      </Form>
      {letter.state === "success" && <Banner tone="green">Письмо отправлено, номер {letter.result?.id}</Banner>}
      {letter.state === "canceled" && <Banner>Отправка отменена</Banner>}
      {letter.error && <Banner tone="red">{letter.error.message}</Banner>}
    </Card>
  );
}
