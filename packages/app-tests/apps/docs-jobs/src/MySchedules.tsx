import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Banner, Button, Card, ErrorScreen, FormDialog, Input, List, ListItem, Menu, Select, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

type Reminder = NonNullable<(typeof api.mySchedules.list)["_return"]>[number];

const PERIODS = [
  { value: "1", label: "Каждый час" },
  { value: "4", label: "Каждые 4 часа" },
  { value: "24", label: "Раз в сутки" },
];

function status({ state, nextAt }: Reminder) {
  if (state === "consent_required") return "Ждёт вашего согласия";
  if (state === "canceled") return "Отменено";
  if (state === "paused") return "На паузе";
  return nextAt ? `Следующее ${new Date(nextAt).toLocaleString("ru", { dateStyle: "short", timeStyle: "short" })}` : undefined;
}

export function MySchedules() {
  const reminders = useQuery(api.mySchedules.list);
  const pause = useMutation(api.mySchedules.pause);
  const resume = useMutation(api.mySchedules.resume);
  const cancel = useMutation(api.mySchedules.cancel);
  const [editing, setEditing] = useState<Reminder | "new" | null>(null);
  if (reminders && reminders.isErr()) return <ErrorScreen error={reminders.error} />;

  const actions = (one: Reminder) => [
    { label: "Изменить", icon: "pencil" as const, onSelect: () => setEditing(one) },
    one.state === "paused"
      ? { label: "Возобновить", icon: "play" as const, onSelect: () => resume({ id: one.id }) }
      : { label: "Приостановить", icon: "pause" as const, onSelect: () => pause({ id: one.id }) },
    { label: "Отменить", icon: "trash" as const, danger: true, onSelect: () => cancel({ id: one.id }) },
  ];

  return (
    <Card title="Мои напоминания" actions={<Button onClick={() => setEditing("new")}>Добавить</Button>}>
      {reminders?.value.some((one) => one.state === "consent_required") && (
        <Banner tone="yellow">Откройте приложение заново и разрешите доступ. После этого напоминания начнут приходить.</Banner>
      )}
      <List ariaLabel="Мои напоминания" empty="Напоминаний пока нет" plain>
        {reminders?.value.map((one) => (
          <ListItem
            key={one.id}
            title={one.text}
            description={status(one)}
            end={one.state !== "canceled" && <Menu label="Действия с напоминанием" items={actions(one)} />}
          />
        ))}
      </List>
      {editing && <ReminderForm reminder={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ReminderForm({ reminder, onClose }: { reminder: Reminder | null; onClose: () => void }) {
  const create = useMutation(api.mySchedules.create);
  const change = useMutation(api.mySchedules.change);
  const form = useForm({ text: reminder?.text ?? "", hours: String(reminder?.hours ?? 24) });
  const save = () => {
    const values = { text: form.values.text, hours: Number(form.values.hours) };
    return reminder ? change({ id: reminder.id, ...values }) : create(values);
  };
  return (
    <FormDialog title={reminder ? "Изменить напоминание" : "Новое напоминание"} submit="Сохранить" onSubmit={save} onClose={onClose}>
      <Input label="О чём напомнить" required maxLength={200} {...form.field("text")} />
      <Select label="Как часто" options={PERIODS} {...form.field("hours")} />
    </FormDialog>
  );
}
