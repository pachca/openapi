import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, Facts, Form, Menu, Sheet, Textarea, confirm, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";

const day = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Панель заметки поверх списка: текст целиком, правка на том же месте, удаление внизу. */
export function NoteSheet({ note, onClose }: { note: { _id: Id<"notes">; _creationTime: number; text: string; editedAt?: number }; onClose: () => void }) {
  const update = useMutation(api.notes.update);
  const remove = useMutation(api.notes.remove);
  const form = useForm({ text: note.text });
  const [editing, setEditing] = useState(false);

  const onRemove = async () => {
    if (!(await confirm({ title: "Удаление заметки", text: "Действие нельзя отменить.", confirm: "Удалить", danger: true }))) return;
    const removeResult = await remove({ id: note._id });
    if (removeResult.isErr()) return removeResult;
    onClose();
  };

  if (editing)
    return (
      // unsaved спросит, прежде чем потерять набранное. После «Сохранить» панель сама вернётся к заметке
      <Sheet title="Правка заметки" onBack={() => setEditing(false)} unsaved={form.changed} onClose={onClose}>
        <Form submit="Сохранить" disabled={!form.changed} onSubmit={() => update({ id: note._id, text: form.values.text })}>
          <Textarea label="Текст" required maxLength={200} {...form.field("text")} />
        </Form>
      </Sheet>
    );

  const onEdit = () => {
    form.reset({ text: note.text });
    setEditing(true);
  };
  return (
    <Sheet
      title="Заметка"
      heading={note.text} // крупно вверху. У заметки нет названия, поэтому здесь её текст
      actions={
        <>
          <Button icon="edit" onClick={onEdit}>
            Редактировать
          </Button>
          <Menu label="Действия с заметкой" items={[{ label: "Удалить заметку", icon: "trash", danger: true, onSelect: onRemove }]} />
        </>
      }
      onClose={onClose}
    >
      <Facts
        items={[
          { label: "Создана", icon: "calendar", value: day.format(note._creationTime) },
          ...(note.editedAt ? [{ label: "Изменена", icon: "edit" as const, value: day.format(note.editedAt) }] : []),
        ]}
      />
    </Sheet>
  );
}
