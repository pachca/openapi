import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Badge, Button, confirm, Empty, Facts, Form, FormDialog, Loading, Menu, Person, Sheet, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { kindOf } from "../../shared/kinds";
import { daysName, periodName } from "../../shared/text";
import { VacationFields, valuesOf } from "./NewVacation";

type Record = {
  _id: Id<"vacations">;
  owner: string;
  ownerName: string;
  ownerPhoto?: string;
  ownerTags: string[];
  from: string;
  to: string;
  kind?: string;
  comment?: string;
  state?: string;
  reason?: string;
  approver?: string;
  approverName?: string;
  approverPhoto?: string;
  canDecide: boolean;
};

type Props = {
  /** `undefined` пока загружается, `null` если записи нет */
  vacation: Record | null | undefined;
  me: string;
  onClose: () => void;
  /** Назад в карточку сотрудника, из которой открыли запись */
  onBack?: () => void;
  /** Нажатие на имя: открыть карточку сотрудника */
  onPerson: (vacation: Record) => void;
};

/** Состояние согласования: у записей без согласующего его нет. */
const STATES = {
  pending: <Badge tone="yellow" icon="clock">Ждёт согласования</Badge>,
  rejected: <Badge tone="red">Отклонён</Badge>,
  approved: <Badge tone="green">Согласован</Badge>,
};

/** Причину отказа увидит сотрудник: без неё непонятно, на какие даты переносить. */
function Reject({ id, onClose }: { id: Id<"vacations">; onClose: () => void }) {
  const decide = useMutation(api.approval.decide);
  const form = useForm({ reason: "" });
  return (
    <FormDialog title="Отклонить отпуск" submit="Отклонить" onSubmit={() => decide({ id, approve: false, reason: form.values.reason })} onClose={onClose}>
      <Textarea label="Причина" required autoFocus rows={3} maxLength={500} hint="Её увидит сотрудник" {...form.field("reason")} />
    </FormDialog>
  );
}

export function Vacation({ vacation, me, onClose, onBack, onPerson }: Props) {
  const update = useMutation(api.vacations.update);
  const remove = useMutation(api.vacations.remove);
  const decide = useMutation(api.approval.decide);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const form = useForm(valuesOf(vacation ?? undefined));

  if (!vacation) {
    return (
      <Sheet title="Отсутствие" onBack={onBack} onClose={onClose}>
        {vacation === undefined ? <Loading /> : <Empty icon="calendar" title="Записи нет" description="Её удалили или отпуск отклонили" />}
      </Sheet>
    );
  }

  const { _id: id, owner, from, to, comment } = vacation;
  const kind = kindOf(vacation.kind);
  const own = owner === me;
  const edit = () => {
    form.reset(valuesOf(vacation));
    setEditing(true);
  };
  const save = () => update({ id, ...form.values, offset: new Date().getTimezoneOffset() });
  const drop = async () => {
    const text = `Запись «${kind.name}, ${periodName(from, to)}» пропадёт из календаря. Действие нельзя отменить.`;
    if (!(await confirm({ title: "Удаление записи", text, confirm: "Удалить", danger: true }))) return;
    const removeResult = await remove({ id });
    if (removeResult.isErr()) return removeResult;
    onClose();
  };

  const actions = vacation.canDecide ? (
    <>
      <Button variant="primary" icon="check" onClick={() => decide({ id, approve: true })}>
        Согласовать
      </Button>
      <Button icon="x" onClick={() => setRejecting(true)}>
        Отклонить
      </Button>
    </>
  ) : own ? (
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
  );

  return (
    <Sheet
      title={editing ? "Редактирование" : kind.name}
      onBack={editing ? () => setEditing(false) : onBack}
      unsaved={editing && form.changed}
      heading={!editing && periodName(from, to)}
      headingDescription={!editing && daysName(daysIn(from, to))}
      actions={!editing && actions}
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <VacationFields form={form} me={me} except={id} />
        </Form>
      ) : (
        <Facts
          items={[
            { label: "Сотрудник", value: <Person name={vacation.ownerName} src={vacation.ownerPhoto} onClick={() => onPerson(vacation)} /> },
            // Записи без согласующего записаны сразу, им строки согласования не нужны
            ...(vacation.approverName
              ? [
                  { label: "Согласование", value: STATES[vacation.state === "pending" || vacation.state === "rejected" ? vacation.state : "approved"] },
                  { label: "Согласующий", value: <Person name={vacation.approverName} src={vacation.approverPhoto} /> },
                ]
              : []),
            ...(vacation.state === "rejected" ? [{ label: "Причина отказа", value: vacation.reason || "Не указана" }] : []),
            { label: "Комментарий", value: comment || "Нет" },
          ]}
        />
      )}
      {rejecting && <Reject id={id} onClose={() => setRejecting(false)} />}
    </Sheet>
  );
}
