import { useMutation } from "@pachca/app-react";
import { Badge, Button, Checkbox, Divider, Facts, List, ListItem, Markdown, Progress } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { duration, STAGES } from "../shared/plans";

export type Task = { id: Id<"tasks">; stage: string; title: string; minutes: number; text: string; done: boolean; doneBy?: string };

/** Шаги одного этапа: полоса «3 из 5» и список с флажками. Строка открывает шаг. */
export function StepList({ tasks, canCheck, onOpen }: { tasks: Task[]; canCheck: boolean; onOpen: (task: Task) => void }) {
  const check = useMutation(api.plans.check);
  return (
    <>
      <Progress label="Пройдено" value={tasks.filter((t) => t.done).length} max={tasks.length} segments />
      <List ariaLabel="Шаги плана" empty="В этом этапе шагов нет">
        {tasks.map((task) => (
          <ListItem
            key={task.id}
            title={task.title}
            done={task.done}
            start={<Checkbox label={`Выполнено: ${task.title}`} hideLabel checked={task.done} disabled={!canCheck} onChange={(done) => check({ id: task.id, done })} />}
            meta={duration(task.minutes)}
            onClick={() => onOpen(task)}
          />
        ))}
      </List>
    </>
  );
}

/** Главная кнопка шага в панели: отметить или снять отметку. */
export function StepButton({ task, canCheck }: { task: Task; canCheck: boolean }) {
  const check = useMutation(api.plans.check);
  if (!canCheck) return null;
  return task.done ? (
    <Button icon="x" onClick={() => check({ id: task.id, done: false })}>
      Снять отметку
    </Button>
  ) : (
    <Button variant="primary" icon="check" onClick={() => check({ id: task.id, done: true })}>
      Выполнено
    </Button>
  );
}

/** Что сделать на шаге: описание со ссылками на материалы, длительность и отметка. */
export function StepBody({ task }: { task: Task }) {
  return (
    <>
      {task.text && <Markdown text={task.text} />}
      <Divider />
      <Facts
        items={[
          { label: "Сколько займёт", icon: "clock", value: duration(task.minutes) },
          { label: "Этап", icon: "calendar", value: STAGES[task.stage]?.name ?? task.stage },
          { label: "Состояние", icon: "circle-check", value: task.done ? <Badge tone="green">Выполнен</Badge> : <Badge tone="gray">Не начат</Badge> },
          ...(task.doneBy ? [{ label: "Кто отметил", value: task.doneBy }] : []),
        ]}
      />
    </>
  );
}
