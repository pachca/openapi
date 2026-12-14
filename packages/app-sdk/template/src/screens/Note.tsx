import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useJob, useMutation, useQuery } from "@pachca/app-react";
import { Banner, Button, Card, Empty, IconButton, Loading, Page, Row, Text, confirm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";

const day = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function NoteScreen() {
  const { id } = useParams({ from: "/notes/$id" });
  const noteId = Number(id) as Id<"notes">;
  const note = useQuery(api.notes.get, { id: noteId });
  const remove = useMutation(api.notes.remove);
  const send = useJob(api.notes.send, { key: `note:${id}` });
  const navigate = useNavigate();

  if (note === undefined) return <Loading />;
  if (note === null) return <Empty title="Заметки нет" actions={<Button render={<Link to="/notes" />}>К заметкам</Button>} />;

  const onRemove = async () => {
    if (!(await confirm({ title: "Удаление заметки", text: "Действие нельзя отменить.", confirm: "Удалить", danger: true }))) return;
    await remove({ id: noteId });
    await navigate({ to: "/notes" });
  };

  // Экран одной записи: заголовок со стрелкой «Назад» и кнопки записи встают в шапку приложения вместо вкладок
  return (
    <Page width="narrow" title="Заметка" back={<Link to="/notes" />} actions={<IconButton icon="trash" label="Удалить" danger onClick={onRemove} />}>
      <Card description={day.format(note._creationTime)}>
        <Text>{note.text}</Text>
        <Row>
          <Button variant="primary" busy={send.isRunning} onClick={() => send.start({ text: note.text })}>
            Отправить
          </Button>
          {send.state === "pending" && <Button onClick={() => send.cancel()}>Отменить</Button>}
        </Row>
        {send.state === "success" && <Banner tone="green">Отправлено слов: {send.result?.words}</Banner>}
        {send.state === "canceled" && <Banner tone="gray">Отправка отменена</Banner>}
        {send.error && <Banner tone="red">{send.error.message}</Banner>}
      </Card>
    </Page>
  );
}
