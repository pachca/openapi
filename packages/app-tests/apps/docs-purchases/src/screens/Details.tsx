import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, Divider, Facts, Form, Menu, Person, Sheet, confirm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "../../shared/board";
import { rubles } from "../money";
import { RequestFields, useRequestForm } from "./RequestForm";

type Props = {
  request: { _id: Id<"requests">; _creationTime: number; title: string; sum: number; category: string; comment?: string; status: string; chat?: number; author: string; authorName: string; authorPhoto?: string };
  me: { id: string; isAdmin: boolean };
  onAuthor: () => void;
  onClose: () => void;
};

export function Details({ request, me, onAuthor, onClose }: Props) {
  const remove = useMutation(api.requests.remove);
  // Менять и удалять: автор, пока заявку не взяли, администратор всегда
  const canChange = me.isAdmin || (request.author === me.id && request.status === FIRST_COLUMN);
  const [editing, setEditing] = useState(false);
  const { form, save, restart } = useRequestForm(request);
  const category = CATEGORIES[request.category];

  const ask = async () => {
    const yes = await confirm({ title: "Удаление заявки", text: `Заявка «${request.title}» пропадёт у всех. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) await remove({ id: request._id });
  };
  const edit = () => {
    restart();
    setEditing(true);
  };

  return (
    <Sheet
      title={editing ? "Редактирование заявки" : "Заявка"}
      description={editing ? undefined : `Подана ${new Date(request._creationTime).toLocaleDateString("ru-RU")}`}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      heading={!editing && request.title}
      actions={
        !editing &&
        (request.chat || canChange) && (
          <>
            {/* Под названием одна главная кнопка: чат заявки, а без чата правка. Остальное в меню */}
            {request.chat ? (
              <Button icon="message-circle" href={`https://app.pachca.com/chats/${request.chat}`}>
                Заявка в чате
              </Button>
            ) : (
              <Button icon="edit" onClick={edit}>
                Редактировать
              </Button>
            )}
            {canChange && (
              <Menu
                label="Действия с заявкой"
                items={[...(request.chat ? [{ label: "Редактировать", icon: "edit" as const, onSelect: edit }] : []), { label: "Удалить", icon: "trash", danger: true, onSelect: ask }]}
              />
            )}
          </>
        )
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <RequestFields form={form} />
        </Form>
      ) : (
        <>
          <Facts
            items={[
              { label: "Сумма", icon: "banknote", value: rubles(request.sum) },
              { label: "Категория", icon: "tag", value: category?.name ?? request.category },
              { label: "Статус", icon: "circle-check", value: COLUMNS[request.status] },
            ]}
          />
          <Divider />
          <Facts
            items={[
              { label: "Автор", value: <Person name={request.authorName} src={request.authorPhoto} onClick={onAuthor} /> },
              ...(request.comment ? [{ label: "Комментарий", value: request.comment }] : []),
            ]}
          />
        </>
      )}
    </Sheet>
  );
}
