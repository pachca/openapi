import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, confirm, Facts, Form, Menu, Person, Sheet, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { kindOf } from "../../shared/kinds";
import { daysName, periodName } from "../text";
import { VacationFields, valuesOf } from "./NewVacation";

type Props = {
  vacation: { _id: Id<"vacations">; owner: string; ownerName: string; ownerPhoto?: string; from: string; to: string; kind?: string; comment?: string };
  own: boolean;
  onSaved: (from: string, to: string) => void;
  onClose: () => void;
  /** Назад в карточку сотрудника, из которой открыли запись */
  onBack?: () => void;
  /** Нажатие на имя: открыть карточку сотрудника */
  onPerson: () => void;
};

export function Vacation({ vacation, own, onSaved, onClose, onBack, onPerson }: Props) {
  const { _id: id, owner, ownerName, ownerPhoto, from, to, comment } = vacation;
  const kind = kindOf(vacation.kind);
  const update = useMutation(api.vacations.update);
  const remove = useMutation(api.vacations.remove);
  const [editing, setEditing] = useState(false);
  const form = useForm(valuesOf(vacation));

  const edit = () => {
    form.reset(valuesOf(vacation));
    setEditing(true);
  };
  const save = async () => {
    const values = { ...form.values };
    await update({ id, ...values, offset: new Date().getTimezoneOffset() });
    onSaved(values.from, values.to);
  };
  // Удалённой записи в списке нет, её панель закроется сама
  const drop = async () => {
    const text = `Запись «${kind.name}, ${periodName(from, to)}» пропадёт из календаря. Действие нельзя отменить.`;
    if (await confirm({ title: "Удаление записи", text, confirm: "Удалить", danger: true })) await remove({ id });
  };

  return (
    <Sheet
      title={editing ? "Редактирование" : kind.name}
      onBack={editing ? () => setEditing(false) : onBack}
      unsaved={editing && form.changed}
      heading={!editing && periodName(from, to)}
      headingDescription={!editing && daysName(daysIn(from, to))}
      actions={
        !editing &&
        (own ? (
          <>
            <Button icon="edit" onClick={edit}>
              Редактировать
            </Button>
            <Menu label="Действия с записью" items={[{ label: "Удалить", icon: "trash", danger: true, onSelect: drop }]} />
          </>
        ) : (
          // Откроется профиль сотрудника в Пачке, из него пишут в личные сообщения
          <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${owner}`}>
            Написать
          </Button>
        ))
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <VacationFields form={form} />
        </Form>
      ) : (
        <Facts
          items={[
            { label: "Сотрудник", value: <Person name={ownerName} src={ownerPhoto} onClick={onPerson} /> },
            { label: "Комментарий", value: comment || "Нет" },
          ]}
        />
      )}
    </Sheet>
  );
}
