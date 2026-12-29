import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Card, Empty, Loading, Person, Segments, Sheet, Split, Toolbar, today } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { dayName, duration, FIRST_STAGE, STAGES } from "../../shared/plans";
import { StepBody, StepButton, StepList } from "../steps";

/** Экран новичка: план этапа и наставник, которому можно написать. */
export function MyPlanScreen() {
  const planResult = useQuery(api.plans.mine);
  const [stage, setStage] = useState(FIRST_STAGE);
  const plan = planResult?.isOk() ? planResult.value : undefined;
  const [opened, setOpened] = useState<Id<"tasks">>();
  if (planResult && planResult.isErr()) return <ErrorScreen error={planResult.error} />;

  if (plan === undefined) return <Loading />;
  if (plan === null) {
    return (
      <Empty
        icon="graduation-cap"
        title="Плана пока нет"
        description="План первых дней появится, когда HR добавит вас в новички. Курсы и документы для начала уже лежат в материалах."
        actions={<Button render={<Link to="/materials" />}>Материалы</Button>}
      />
    );
  }

  const tasks = plan.tasks.filter((t) => t.stage === stage);
  const task = plan.tasks.find((t) => t.id === opened);
  const stages = Object.entries(STAGES).map(([value, { name }]) => ({ value, label: name }));

  return (
    <>
      {/* Этап плана это отбор: слева в строке фильтров. Плашек над планом нет, первый день стоит в подписи плана */}
      <Toolbar>
        <Segments hideLabel label="Этап плана" value={stage} onChange={setStage} options={stages} />
      </Toolbar>
      <Split
        narrow="above"
        aside={
          // Наставник одним блоком: сотрудник крупно и без серой плашки списка, «Написать» строкой внизу карточки
          <Card
            title="Ваш наставник"
            footer={
              <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${plan.mentor.id}`}>
                Написать
              </Button>
            }
          >
            <Person name={plan.mentor.name} src={plan.mentor.photo} size={36} description="Подскажет, если что-то непонятно" />
          </Card>
        }
      >
        <Card
          title={STAGES[stage]!.plan}
          description={[plan.startsOn > today() && `Первый рабочий день ${dayName(plan.startsOn)}`, `всего около ${duration(tasks.reduce((sum, t) => sum + t.minutes, 0))}`].filter(Boolean).join(" · ").replace(/^в/, "В")}
        >
          <StepList tasks={tasks} canCheck={plan.canCheck} onOpen={(t) => setOpened(t.id)} />
        </Card>
      </Split>
      {task && (
        <Sheet
          title="Шаг плана"
          description={STAGES[task.stage]?.name}
          heading={task.title}
          actions={<StepButton task={task} canCheck={plan.canCheck} />}
          onClose={() => setOpened(undefined)}
        >
          <StepBody task={task} />
        </Sheet>
      )}
    </>
  );
}
