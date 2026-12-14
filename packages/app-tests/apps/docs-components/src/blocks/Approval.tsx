import { Button, Card, Row, Stack, Steps, toast } from "@pachca/app-react/ui";

/**
 * Согласование в карточке записи: кто уже решил, кто решает сейчас и кто следующий, ниже решение двумя кнопками.
 * Кнопки видит только тот, чей шаг сейчас. Отказ с причиной спрашивают окном `FormDialog`.
 */
export function Approval() {
  return (
    <Card title="Согласование">
      <Stack gap={16}>
        <Steps
          ariaLabel="Согласование заявки"
          items={[
            { title: "Руководитель", state: "done", person: { name: "Игорь Смирнов" }, date: "2026-12-01T10:12" },
            { title: "Бухгалтерия", state: "current", person: { name: "Анна Орлова" }, note: "Проверяю, хватает ли бюджета на декабрь" },
            { title: "Финансовый директор", state: "waiting", person: { name: "Ольга Серова" } },
          ]}
        />
        <Row>
          <Button variant="primary" icon="check" onClick={() => toast("Согласовано", { tone: "success" })}>
            Согласовать
          </Button>
          <Button icon="x" onClick={() => toast("Отклонено")}>
            Отклонить
          </Button>
        </Row>
      </Stack>
    </Card>
  );
}
