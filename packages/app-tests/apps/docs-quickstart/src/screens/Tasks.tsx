import { useMutation, useQuery } from "@pachca/app-react";
import { Card, Checkbox, Empty, Form, Input, List, ListItem, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function TasksScreen() {
  const tasks = useQuery(api.tasks.list);
  const add = useMutation(api.tasks.add);
  const toggle = useMutation(api.tasks.toggle);
  const form = useForm({ text: "" });

  const submit = async () => {
    await add(form.values);
    form.reset();
  };

  return (
    <>
      <Card>
        <Form submit="Добавить" onSubmit={submit}>
          <Input label="Новое дело" hideLabel placeholder="Новое дело" required maxLength={200} {...form.field("text")} />
        </Form>
      </Card>
      <List ariaLabel="Дела" empty={<Empty title="Дел пока нет" description="Напишите первое в поле выше" />}>
        {tasks?.map((task) => (
          <ListItem
            key={task._id}
            title={task.text}
            done={task.done}
            start={<Checkbox label={task.text} hideLabel checked={task.done} onChange={() => toggle({ id: task._id })} />}
          />
        ))}
      </List>
    </>
  );
}
