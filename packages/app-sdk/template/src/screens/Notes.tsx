import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Card, Empty, Form, Input, List, ListItem, Page, Text, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function NotesScreen() {
  const notes = useQuery(api.notes.list);
  const add = useMutation(api.notes.add).withOptimisticUpdate((store, { text }) => {
    const list = store.getQuery(api.notes.list, {});
    if (list) store.setQuery(api.notes.list, {}, [{ _id: -Date.now(), _creationTime: Date.now(), text, owner: "" } as (typeof list)[number], ...list]);
  });
  const form = useForm({ text: "" });

  const submit = async () => {
    await add(form.values);
    form.reset();
  };

  return (
    <Page width="narrow">
      <Card>
        <Form submit="Добавить" onSubmit={submit}>
          <Input label="Новая заметка" hideLabel placeholder="Новая заметка" required maxLength={200} {...form.field("text")} />
        </Form>
      </Card>
      <List ariaLabel="Заметки" empty={<Empty title="Заметок пока нет" description="Напишите первую в поле выше" />}>
        {notes?.map((note) => (
          <ListItem key={note._id} title={note.text} render={<Link to="/notes/$id" params={{ id: String(note._id) }} />} />
        ))}
      </List>
      <Text tone="muted" size="sm">
        Из чата с ботом приложения заметку добавляет сообщение «/note» с текстом. <a href="https://dev.pachca.com/guides/apps/bot">Как добавить бота</a>
      </Text>
    </Page>
  );
}
