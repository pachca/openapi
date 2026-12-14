import { useState } from "react";
import { useAction, useJob } from "@pachca/app-react";
import { Banner, Button, Card, Empty, Form, Input, List, ListItem, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Contacts() {
  const search = useAction(api.crm.search);
  const deal = useJob(api.crm.addDeal);
  const form = useForm({ text: "" });
  const [found, setFound] = useState<{ id: string; name: string }[]>();

  // Отказ поиска, например «CRM не отвечает, попробуйте позже», форма покажет над кнопкой
  return (
    <Card title="Контакты из CRM">
      <Form submit="Найти" onSubmit={async () => setFound(await search(form.values))}>
        <Input label="Имя контакта" hideLabel placeholder="Имя контакта" required {...form.field("text")} />
      </Form>
      {found && (
        <List ariaLabel="Контакты" empty={<Empty title="Никого не нашли" />}>
          {found.map((c) => (
            <ListItem
              key={c.id}
              title={c.name}
              end={
                <Button size="sm" busy={deal.isRunning} onClick={() => deal.start({ contact: c.id, title: "Новая сделка" })}>
                  Создать сделку
                </Button>
              }
            />
          ))}
        </List>
      )}
      {deal.state === "success" && <Banner tone="green">Сделка создана, номер {deal.result?.id}</Banner>}
      {deal.error && <Banner tone="red">{deal.error.message}</Banner>}
    </Card>
  );
}
