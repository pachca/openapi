import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Badge,
  Button,
  Checkbox,
  Divider,
  Dot,
  Empty,
  ExpandableText,
  Facts,
  Form,
  List,
  ListItem,
  Loading,
  Markdown,
  Menu,
  Person,
  Select,
  Sheet,
  Tabs,
  confirm,
  today,
} from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { COLUMNS, LAST_COLUMN, LIMITS, PROJECTS, shown } from "../shared/tasks";
import { Comments } from "./Comments";
import { columns, dueTone } from "./looks";
import { TaskFields, useTaskForm } from "./TaskForm";

type Task = NonNullable<(typeof api.tasks.get)["_return"]>;

/** Описание, чек-лист и комментарии вкладками сразу под названием: вкладки остаются наверху панели, пока листают длинный список. */
function Tabbed({ task }: { task: Task }) {
  const check = useMutation(api.tasks.check);
  const [tab, setTab] = useState<"about" | "checklist" | "comments">("about");
  const now = today();

  return (
    <>
      <Tabs
        ariaLabel="Задача"
        value={tab}
        onChange={setTab}
        items={[
          { value: "about", label: "Описание" },
          { value: "checklist", label: "Чек-лист", count: task.checks > 0 ? `${task.checked}/${task.checks}` : undefined },
          { value: "comments", label: "Комментарии", count: task.comments || undefined },
        ]}
      />
      {tab === "about" && (
        <>
          {task.text && (
            <ExpandableText lines={6}>
              <Markdown text={task.text} />
            </ExpandableText>
          )}
          <Facts
            items={[
              // Кто может менять задачу, видит статус выбором под названием
              ...(task.canChange ? [] : [{ label: "Статус", icon: "circle-check" as const, value: COLUMNS[task.status] ?? task.status }]),
              ...(task.urgent ? [{ label: "Срочность", icon: "zap" as const, value: "Срочная" }] : []),
              { label: "Проект", icon: "folder", value: PROJECTS[task.project]?.name ?? task.project },
              {
                label: "Срок",
                icon: "clock",
                value: task.dueOn && (dueTone(task.dueOn, now, task.status) === "red" ? <Badge tone="red">{`${shown(task.dueOn)}, срок прошёл`}</Badge> : shown(task.dueOn)),
              },
            ]}
          />
          <Divider />
          <Facts
            items={[
              { label: "Исполнитель", value: task.assigneeName ? <Person name={task.assigneeName} src={task.assigneePhoto} /> : "Не назначен" },
              { label: "Автор", value: <Person name={task.authorName} src={task.authorPhoto} /> },
            ]}
          />
        </>
      )}
      {tab === "checklist" && (
        <List
          ariaLabel="Чек-лист"
          plain
          empty={<Empty icon="list-checks" title="Пунктов нет" description={task.canChange ? "Добавьте их в правке задачи." : undefined} />}
        >
          {task.checklist.map((item) => (
            <ListItem
              key={item.id}
              title={item.text}
              done={item.done}
              start={<Checkbox label={item.text} hideLabel checked={item.done} disabled={!task.canChange} onChange={(done) => check({ id: item.id, done })} />}
            />
          ))}
        </List>
      )}
      {tab === "comments" && (
        <TaskComments task={task._id} />
      )}
    </>
  );
}

/** Комментарии грузятся, только когда открыта их вкладка. */
function TaskComments({ task }: { task: Id<"tasks"> }) {
  const commentsResult = useQuery(api.comments.list, { task });
  const comments = commentsResult?.isOk() ? commentsResult.value : undefined;
  const add = useMutation(api.comments.add);
  if (commentsResult && commentsResult.isErr()) return <ErrorScreen error={commentsResult.error} />;
  return <Comments data={comments} placeholder="Комментарий к задаче" maxLength={LIMITS.comment} onSend={(text) => add({ task, text })} />;
}

/** Панель задачи: что сделать, кто и к какому сроку, чек-лист и обсуждение. Правят её в той же панели автор и исполнитель. */
export function TaskSheet({ id, onClose }: { id: Id<"tasks">; onClose: () => void }) {
  const taskResult = useQuery(api.tasks.get, { id });
  const task = taskResult?.isOk() ? taskResult.value : undefined;
  const move = useMutation(api.tasks.move);
  const take = useMutation(api.tasks.take);
  const remove = useMutation(api.tasks.remove);
  const [editing, setEditing] = useState(false);
  const { form, save, restart } = useTaskForm(task ?? undefined);

  if (taskResult && taskResult.isErr()) return <ErrorScreen error={taskResult.error} />;
  if (task === undefined) {
    return (
      <Sheet title="Задача" onClose={onClose}>
        <Loading />
      </Sheet>
    );
  }
  if (task === null) {
    return (
      <Sheet title="Задача" onClose={onClose}>
        <Empty icon="search" title="Задачу удалили" description="Её больше нет на доске." />
      </Sheet>
    );
  }

  const ask = async () => {
    const yes = await confirm({ title: "Удаление задачи", text: `Задача «${task.title}» пропадёт у всех вместе с чек-листом и комментариями. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) {
      const removeResult = await remove({ id });
      if (removeResult.isErr()) return removeResult;
      onClose();
    }
  };
  const edit = () => {
    restart();
    setEditing(true);
  };
  // Задачу без исполнителя берёт себе любой сотрудник, пока она не готова
  const free = !task.assignee && task.status !== LAST_COLUMN;
  // Статус выбирают здесь же: на телефоне карточку не перетащить
  const statuses = columns.map((c) => ({ value: c.id, label: c.title, start: <Dot tone={c.tone} /> }));
  return (
    <Sheet
      title={editing ? "Редактирование задачи" : "Задача"}
      description={editing ? undefined : `#${task.number} · создана ${new Date(task._creationTime).toLocaleDateString("ru-RU")}`}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      heading={!editing && task.title}
      actions={
        !editing &&
        (task.canChange || free) && (
          <>
            {/* Свободную задачу берут одной кнопкой, дальше статус, правка и удаление в меню рядом */}
            {free && (
              <Button variant="primary" icon="hand" onClick={() => take({ id })}>
                Взять в работу
              </Button>
            )}
            {task.canChange && (
              <>
                <Select label="Статус" hideLabel value={task.status} onChange={(status) => move({ id, status })} options={statuses} />
                <Menu
                  label="Действия с задачей"
                  items={[
                    { label: "Редактировать", icon: "edit", onSelect: edit },
                    { label: "Удалить задачу", icon: "trash", danger: true, onSelect: ask },
                  ]}
                />
              </>
            )}
          </>
        )
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <TaskFields form={form} />
        </Form>
      ) : (
        <Tabbed task={task} />
      )}
    </Sheet>
  );
}
