import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Card, confirm, Empty, FormDialog, Input, List, ListItem, Loading, Menu, NumberInput, Page, Segments, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { count, duration, FIRST_STAGE, STAGES } from "../../shared/plans";

type Step = { _id: Id<"steps">; stage: string; title: string; minutes: number; text: string };

/** Шаг шаблона: новый или изменённый. Ссылки на курсы и документы пишут прямо в описании. */
function StepForm({ template, step, onClose }: { template: Id<"templates">; step?: Step; onClose: () => void }) {
  const add = useMutation(api.templates.addStep);
  const update = useMutation(api.templates.updateStep);
  const form = useForm({ stage: step?.stage ?? FIRST_STAGE, title: step?.title ?? "", minutes: (step?.minutes ?? 15) as number | null, text: step?.text ?? "" });
  const submit = () => {
    const values = { ...form.values, minutes: form.values.minutes ?? 0 };
    return step ? update({ id: step._id, ...values }) : add({ template, ...values });
  };
  return (
    <FormDialog title={step ? "Шаг плана" : "Новый шаг"} submit={step ? "Сохранить" : "Добавить"} onSubmit={submit} onClose={onClose}>
      <Segments label="Этап" options={Object.fromEntries(Object.entries(STAGES).map(([key, s]) => [key, s.name]))} {...form.field("stage")} />
      <Input label="Что сделать" required maxLength={120} placeholder="Пройти вводный курс" {...form.field("title")} />
      <NumberInput label="Сколько займёт" required min={5} max={480} step={5} unit="мин" {...form.field("minutes")} />
      <Textarea label="Описание" rows={6} maxLength={4000} hint="Ссылка на материал: [Как мы работаем](https://…)" {...form.field("text")} />
    </FormDialog>
  );
}

function RenameForm({ id, title, onClose }: { id: Id<"templates">; title: string; onClose: () => void }) {
  const rename = useMutation(api.templates.rename);
  const form = useForm({ title });
  return (
    <FormDialog title="Название шаблона" submit="Сохранить" onSubmit={() => rename({ id, ...form.values })} onClose={onClose}>
      <Input label="Название" required maxLength={120} {...form.field("title")} />
    </FormDialog>
  );
}

/** Экран шаблона: шаги по этапам, порядок меняют кнопками меню. */
export function TemplateScreen() {
  const { id: raw } = useParams({ strict: false });
  const id = Number(raw) as Id<"templates">;
  const templateResult = useQuery(api.templates.get, { id });
  const move = useMutation(api.templates.moveStep);
  const removeStep = useMutation(api.templates.removeStep);
  const remove = useMutation(api.templates.remove);
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Step | "new">();
  const [renaming, setRenaming] = useState(false);

  if (templateResult && templateResult.isErr()) return <ErrorScreen error={templateResult.error} />;
  const template = templateResult?.value;
  if (template === undefined) return <Loading />;
  if (template === null) return <Empty icon="list-checks" title="Шаблон удалили" actions={<Button render={<Link to="/settings" />}>К шаблонам</Button>} />;

  const ask = async () => {
    const yes = await confirm({ title: "Удаление шаблона", text: `Шаблон «${template.title}» пропадёт. Планы новичков, собранные по нему, останутся.`, confirm: "Удалить", danger: true });
    if (!yes) return;
    const removeResult = await remove({ id });
    if (removeResult.isErr()) return removeResult;
    await navigate({ to: "/settings" });
  };

  return (
    <Page
      width="narrow"
      title={template.title}
      back={<Link to="/settings" />}
      actions={
        <>
          <Menu
            label="Действия с шаблоном"
            trigger={<Button>Ещё</Button>}
            items={[
              { label: "Переименовать", icon: "edit", onSelect: () => setRenaming(true) },
              { label: "Удалить", icon: "trash", danger: true, onSelect: ask },
            ]}
          />
          <Button variant="primary" narrowIcon="plus" onClick={() => setEditing("new")}>
            Шаг
          </Button>
        </>
      }
    >
      {Object.entries(STAGES).map(([stage, { name }]) => {
        const steps = template.steps.filter((s) => s.stage === stage);
        return (
          <Card key={stage} title={name} description={steps.length ? `${count(steps.length, "шаг", "шага", "шагов")}, всего около ${duration(steps.reduce((sum, s) => sum + s.minutes, 0))}` : undefined}>
            <List ariaLabel={name} empty="Шагов пока нет">
              {steps.map((step, i) => (
                <ListItem
                  key={step._id}
                  title={step.title}
                  meta={duration(step.minutes)}
                  onClick={() => setEditing(step)}
                  end={
                    <Menu
                      label="Действия с шагом"
                      items={[
                        ...(i > 0 ? [{ label: "Выше", icon: "arrow-up" as const, onSelect: () => move({ id: step._id, up: true }) }] : []),
                        ...(i < steps.length - 1 ? [{ label: "Ниже", icon: "arrow-down" as const, onSelect: () => move({ id: step._id, up: false }) }] : []),
                        { label: "Удалить", icon: "trash", danger: true, onSelect: () => removeStep({ id: step._id }) },
                      ]}
                    />
                  }
                />
              ))}
            </List>
          </Card>
        );
      })}
      {editing && <StepForm template={id} step={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {renaming && <RenameForm id={id} title={template.title} onClose={() => setRenaming(false)} />}
    </Page>
  );
}
