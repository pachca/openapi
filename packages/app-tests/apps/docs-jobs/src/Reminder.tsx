import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Card, DateInput, Form, Input, List, ListItem, Row, TimeInput, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Reminder() {
  const add = useMutation(api.reminders.add);
  const remindersResult = useQuery(api.reminders.list);
  const form = useForm({ text: "", day: "", time: "10:00" });

  // День и время без пояса: браузер прочтёт их во времени сотрудника
  if (remindersResult && remindersResult.isErr()) return <ErrorScreen error={remindersResult.error} />;
  const reminders = remindersResult?.value;
  const save = async () => {
    const { text, day, time } = form.values;
    const addResult = await add({ text, at: new Date(`${day}T${time}`).getTime() });
    if (addResult.isErr()) return addResult;
    form.reset();
  };

  return (
    <>
      <Card>
        <Form submit="Напомнить" onSubmit={save}>
          <Input label="О чём напомнить" required {...form.field("text")} />
          <Row align="start">
            <DateInput label="День" required {...form.field("day")} />
            <TimeInput label="Время" required {...form.field("time")} />
          </Row>
        </Form>
      </Card>
      <List ariaLabel="Напоминания" empty="Напоминаний нет">
        {reminders?.map((r) => (
          <ListItem key={r._id} title={r.text} meta={new Date(r.at).toLocaleString("ru")} />
        ))}
      </List>
    </>
  );
}
