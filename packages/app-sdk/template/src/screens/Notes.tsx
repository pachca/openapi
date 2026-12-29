import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Empty, List, ListItem, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { NoteSheet } from "../NoteSheet";

const day = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });

export function NotesScreen() {
  const notesResult = useQuery(api.notes.list); // undefined, пока грузится: список сам показывает загрузку
  const [openId, setOpenId] = useState<number>();
  if (notesResult && notesResult.isErr()) return <ErrorScreen error={notesResult.error} />;
  const notes = notesResult?.value;
  const open = notes?.find((note) => note._id === openId);
  return (
    <>
      <List ariaLabel="Заметки" empty={<Empty icon="file-text" title="Заметок пока нет" description="Добавьте первую кнопкой вверху. Её увидите только вы" />}>
        {notes?.map((note) => (
          <ListItem key={note._id} title={note.text} meta={day.format(note._creationTime)} onClick={() => setOpenId(note._id)} />
        ))}
      </List>
      <Text tone="muted" size="sm">
        Заметку можно добавить и из чата: напишите боту приложения «/note» с текстом. <a href="https://dev.pachca.com/guides/apps/bot">Как добавить бота</a>
      </Text>
      {open && <NoteSheet note={open} onClose={() => setOpenId(undefined)} />}
    </>
  );
}
