import { createContext, use, useEffect } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Checkbox, DateInput, FormDialog, ListInput, type ListInputItem, PeopleSelect, Select, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { COLUMNS, FIRST_COLUMN, LIMITS } from "../shared/tasks";
import { projects } from "./looks";

/** Открыть окно новой задачи с любого экрана: из шапки, с пустой доски и из колонки доски (тогда задача встанет в неё). */
export const NewTaskContext = createContext<(status?: string) => void>(() => {});
export const useNewTask = () => use(NewTaskContext);

type Task = { _id: Id<"tasks">; title: string; text?: string; project: string; urgent: boolean; dueOn?: string; assignee?: string; checklist: { id: Id<"checks">; text: string }[] };

const valuesOf = (task?: Task) => ({
  title: task?.title ?? "",
  text: task?.text ?? "",
  project: task?.project ?? projects[0]!.value,
  urgent: task?.urgent ?? false,
  dueOn: task?.dueOn ?? "",
  assignee: task?.assignee ?? "",
  checklist: (task?.checklist.map((c) => ({ id: String(c.id), label: c.text })) ?? []) as ListInputItem[],
});

/** Поля задачи и отправка: для окна новой задачи и для правки в панели. */
export function useTaskForm(task?: Task, status?: string) {
  const create = useMutation(api.tasks.create);
  const update = useMutation(api.tasks.update);
  const form = useForm(valuesOf(task));
  const save = async () => {
    // Строка прежнего пункта несёт его id: так сервер сохранит отметку
    const known = new Map(task?.checklist.map((c) => [String(c.id), c.id]));
    const values = { ...form.values, checklist: form.values.checklist.map((item) => ({ id: known.get(item.id), text: item.label })) };
    if (task) return update({ id: task._id, ...values });
    return create({ ...values, status });
  };
  // Начать правку с того, что в задаче сейчас
  const restart = () => form.reset(valuesOf(task));
  return { form, save, restart };
}

export function TaskFields({ form }: { form: ReturnType<typeof useTaskForm>["form"] }) {
  const peopleResult = useQuery(api.team.list);
  const refresh = useMutation(api.team.refresh);
  // Форма открыта: список сотрудников сверяется с Пачкой, новые появятся в выборе сами
  useEffect(() => {
    void refresh({}).unwrapOr(null); // список останется прежним
  }, [refresh]);
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  return (
    <>
      {/* Название бывает длинным: поле растёт с текстом. Переносы строк в названии не нужны */}
      <Textarea label="Задача" rows={1} required maxLength={LIMITS.title} {...form.field("title")} onChange={(title) => form.set("title", title.replace(/\n/g, " "))} />
      <Textarea label="Описание" maxLength={LIMITS.text} {...form.field("text")} />
      <PeopleSelect label="Исполнитель" hint="Бот напишет ему в личные сообщения" options={people} {...form.field("assignee")} />
      <Select label="Проект" required options={projects} {...form.field("project")} />
      <DateInput label="Срок" {...form.field("dueOn")} />
      <Checkbox label="Срочная" hint="На карточке появится красная плашка" {...form.check("urgent")} />
      <ListInput label="Чек-лист" min={1} max={LIMITS.checks} maxLength={LIMITS.check} placeholder="Пункт" addLabel="Добавить пункт" {...form.field("checklist")} />
    </>
  );
}

export function NewTask({ status, onClose }: { status?: string; onClose: () => void }) {
  const { form, save } = useTaskForm(undefined, status);
  return (
    <FormDialog title={status && status !== FIRST_COLUMN ? `Новая задача в «${COLUMNS[status]}»` : "Новая задача"} submit="Создать" onSubmit={save} onClose={onClose}>
      <TaskFields form={form} />
    </FormDialog>
  );
}
