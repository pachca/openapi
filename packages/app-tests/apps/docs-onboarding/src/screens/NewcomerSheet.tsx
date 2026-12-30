import { useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Button, confirm, DateInput, Empty, Facts, Form, Loading, Menu, PeopleSelect, Person, Sheet, Tabs, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { dayName, STAGES } from "../../shared/plans";
import { StepBody, StepButton, StepList } from "../steps";

/** План новичка поверх списка новичков. По ссылке из сообщения бота открывается так же. */
export function NewcomerSheet() {
  const { id } = useParams({ strict: false });
  const planResult = useQuery(api.newcomers.get, { id: Number(id) as Id<"newcomers"> });
  const accessResult = useQuery(api.newcomers.access);
  const remove = useMutation(api.newcomers.remove);
  const navigate = useNavigate();
  const [stage, setStage] = useState<string>("info"); // первая вкладка «Инфо», дальше этапы плана
  const [opened, setOpened] = useState<Id<"tasks">>();
  const [editing, setEditing] = useState(false);
  const update = useMutation(api.newcomers.update);
  const teamResult = useQuery(api.team.list, editing ? {} : "skip");
  const form = useForm({ startsOn: "", mentor: "" });
  if (planResult && planResult.isErr()) return <ErrorScreen error={planResult.error} />;
  const plan = planResult?.value;
  if (accessResult && accessResult.isErr()) return <ErrorScreen error={accessResult.error} />;
  const access = accessResult?.value;
  if (teamResult && teamResult.isErr()) return <ErrorScreen error={teamResult.error} />;
  const team = teamResult?.value;
  const close = () => navigate({ to: "/newcomers" });

  if (!plan) {
    return (
      <Sheet title="План новичка" onClose={close}>
        {plan === undefined ? <Loading /> : <Empty icon="users" title="Новичка убрали" description="Его план больше не ведут" />}
      </Sheet>
    );
  }

  const task = plan.tasks.find((t) => t.id === opened);
  if (task) {
    return (
      <Sheet title="Шаг плана" description={plan.newcomer.name} heading={task.title} actions={<StepButton task={task} canCheck={plan.canCheck} />} onBack={() => setOpened(undefined)} onClose={close}>
        <StepBody task={task} />
      </Sheet>
    );
  }

  const ask = async () => {
    const yes = await confirm({ title: "Убрать новичка", text: `План ${plan.newcomer.name} пропадёт вместе с отметками. Действие нельзя отменить.`, confirm: "Убрать", danger: true });
    if (!yes) return;
    const removeResult = await remove({ id: plan.id });
    if (removeResult.isErr()) return removeResult;
    await close();
  };

  // Правка в той же панели: день выхода и наставник. План и отметки остаются, приветствие бота переносится
  if (editing) {
    return (
      <Sheet title="Редактирование новичка" description={plan.newcomer.name} onBack={() => setEditing(false)} unsaved={form.changed} onClose={close}>
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={() => update({ id: plan.id, ...form.values })}>
          <DateInput label="Первый рабочий день" required yearArrows={false} {...form.field("startsOn")} />
          <PeopleSelect label="Наставник" required options={team?.filter((p) => p.id !== plan.newcomer.id)} {...form.field("mentor")} />
        </Form>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="План новичка"
      description={`По шаблону «${plan.template}»`}
      media={<Avatar name={plan.newcomer.name} src={plan.newcomer.photo} />}
      heading={plan.newcomer.name}
      actions={
        <>
          <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${plan.newcomer.id}`}>
            Написать
          </Button>
          {access?.hr && (
            <Menu
              label="Действия с планом"
              items={[
                {
                  label: "Редактировать",
                  icon: "edit",
                  onSelect: () => {
                    form.reset({ startsOn: plan.startsOn, mentor: plan.mentor.id });
                    setEditing(true);
                  },
                },
                "divider",
                { label: "Убрать из новичков", icon: "trash", danger: true, onSelect: ask },
              ]}
            />
          )}
        </>
      }
      onClose={close}
    >
      {/* Вкладки сразу под блоком с аватаром и кнопками: сведения о новичке тоже вкладка, первая */}
      <Tabs
        ariaLabel="План новичка"
        value={stage}
        onChange={setStage}
        items={[{ value: "info", label: "Инфо" }, ...Object.entries(STAGES).map(([value, { name }]) => ({ value, label: name }))]}
      />
      {stage === "info" ? (
        <Facts
          items={[
            { label: "Первый день", icon: "calendar", value: dayName(plan.startsOn) },
            { label: "Наставник", value: <Person name={plan.mentor.name} src={plan.mentor.photo} /> },
          ]}
        />
      ) : (
        <StepList tasks={plan.tasks.filter((t) => t.stage === stage)} canCheck={plan.canCheck} onOpen={(t) => setOpened(t.id)} />
      )}
    </Sheet>
  );
}
