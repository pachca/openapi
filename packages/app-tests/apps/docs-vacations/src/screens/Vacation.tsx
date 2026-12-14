import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, confirm, Facts, Form, Heading, IconButton, Menu, Person, Sheet, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { kindOf } from "../../shared/kinds";
import { daysName, periodName } from "../text";
import { VacationFields, valuesOf } from "./NewVacation";

type Props = {
  vacation: { _id: Id<"vacations">; owner: string; ownerName: string; from: string; to: string; kind?: string; comment?: string };
  own: boolean;
  onSaved: (from: string, to: string) => void;
  onClose: () => void;
  /** Назад в карточку сотрудника, из которой открыли запись */
  onBack?: () => void;
  /** Нажатие на имя: открыть карточку сотрудника */
  onPerson: () => void;
};

export function Vacation({ vacation, own, onSaved, onClose, onBack, onPerson }: Props) {
  const { _id: id, owner, ownerName, from, to, comment } = vacation;
  const kind = kindOf(vacation.kind);
  const update = useMutation(api.vacations.update);
  const remove = useMutation(api.vacations.remove);
  const [editing, setEditing] = useState(false);
  const form = useForm(valuesOf(vacation));

  const edit = () => {
    form.reset(valuesOf(vacation));
    setEditing(true);
  };
  // Выбранные даты не пропадают молча: ни по стрелке назад, ни при закрытии панели
  const mayLeave = async () => !editing || !form.changed || (await confirm({ title: "Несохранённые изменения", text: "Изменения в записи пропадут.", confirm: "Не сохранять", danger: true }));
  const save = async () => {
    const values = { ...form.values };
    await update({ id, ...values, offset: new Date().getTimezoneOffset() });
    setEditing(false);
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
      onBack={editing ? async () => (await mayLeave()) && setEditing(false) : onBack}
      onClose={async () => (await mayLeave()) && onClose()}
    >
      {editing ? (
        <Form inline submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <VacationFields form={form} />
        </Form>
      ) : (
        <>
          <Heading
            below
            description={daysName(daysIn(from, to))}
            actions={
              own ? (
                <>
                  <Button icon="edit" onClick={edit}>
                    Редактировать
                  </Button>
                  <Menu trigger={<IconButton icon="ellipsis" size={36} label="Действия с записью" />} items={[{ label: "Удалить", icon: "trash", danger: true, onSelect: drop }]} />
                </>
              ) : (
                // Откроется профиль сотрудника в Пачке, из него пишут в личные сообщения
                <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${owner}`}>
                  Написать
                </Button>
              )
            }
          >
            {periodName(from, to)}
          </Heading>
          <Facts
            items={[
              { label: "Сотрудник", value: <Person name={ownerName} onClick={onPerson} /> },
              { label: "Комментарий", value: comment || "Нет" },
            ]}
          />
        </>
      )}
    </Sheet>
  );
}
