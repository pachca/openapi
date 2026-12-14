import { useState } from "react";
import { Badge, Button, Facts, FormDialog, Heading, List, ListItem, Sheet, Steps, Textarea, toast, useForm } from "@pachca/app-react/ui";

const REQUEST = { title: "Ноутбук для дизайнера", author: "Дарья Титова", sum: 189990 };

/** Отказ с причиной: автор увидит её у шага. */
function Reject({ onClose }: { onClose: () => void }) {
  const form = useForm({ reason: "" });
  return (
    <FormDialog title="Отклонить заявку" submit="Отклонить" onSubmit={() => toast("Заявка отклонена")} onClose={onClose}>
      <Textarea label="Причина" required maxLength={500} {...form.field("reason")} />
    </FormDialog>
  );
}

/**
 * Согласование в панели записи: под названием решение двумя кнопками, ниже поля и цепочка, кто уже решил, кто решает
 * сейчас и кто следующий. Кнопки видит только тот, чей шаг сейчас. Отказ с причиной спрашивают окном `FormDialog`.
 */
export function Approval() {
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  return (
    <>
      <List ariaLabel="Ждут решения">
        <ListItem title={REQUEST.title} description={REQUEST.author} meta="Ждёт со вчера" onClick={() => setOpen(true)} />
      </List>
      {open && (
        <Sheet
          title="Заявка"
          heading={REQUEST.title}
          actions={
            <>
              <Button variant="primary" icon="check" onClick={() => toast("Согласовано", { tone: "success" })}>
                Согласовать
              </Button>
              <Button icon="x" onClick={() => setRejecting(true)}>
                Отклонить
              </Button>
            </>
          }
          onClose={() => setOpen(false)}
        >
          <Facts
            items={[
              { label: "Сумма", icon: "banknote", value: `${REQUEST.sum.toLocaleString("ru-RU")} ₽` },
              { label: "Статус", icon: "circle-check", value: <Badge tone="yellow">Ждёт согласования</Badge> },
            ]}
          />
          <Heading>Согласование</Heading>
          <Steps
            ariaLabel="Согласование заявки"
            items={[
              { title: "Руководитель", state: "done", person: { name: "Игорь Смирнов" }, date: "2026-12-01T10:12" },
              { title: "Бухгалтерия", state: "current", person: { name: "Анна Орлова" }, note: "Проверяю, хватает ли бюджета на декабрь" },
              { title: "Финансовый директор", state: "waiting", person: { name: "Ольга Серова" } },
            ]}
          />
          {rejecting && <Reject onClose={() => setRejecting(false)} />}
        </Sheet>
      )}
    </>
  );
}
