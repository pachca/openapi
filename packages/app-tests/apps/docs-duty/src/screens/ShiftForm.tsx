import { useRef } from "react";
import { useMutation } from "@pachca/app-react";
import { addDays, Checkbox, DateRangeInput, FormDialog, PeopleSelect, Row, TimeInput, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";

export type Member = { id: string; name: string; src?: string };

/** Значения полей: дежурство на неделю с выбранного дня или из записи при правке. Новое по умолчанию с 09:00 до 18:00. */
export const valuesOf = (shift: { userId?: string; backup?: string; from?: string; to?: string; start?: string; end?: string }) => ({
  userId: shift.userId ?? "",
  backup: shift.backup ?? "",
  from: shift.from ?? "",
  to: shift.to ?? (shift.from ? addDays(shift.from, 6) : ""),
  allDay: shift.userId !== undefined && shift.start === undefined, // у нового часы, у прежнего дежурства без часов весь день
  start: shift.start ?? "09:00",
  end: shift.end ?? "18:00",
});

/** Поля формы в аргументы функции: у дежурства на весь день часов нет. */
export const argsOf = ({ allDay, start, end, ...rest }: ReturnType<typeof valuesOf>) => ({ ...rest, ...(!allDay && { start, end }) });

/** Поля дежурства: для окна нового и для правки в панели. */
export function ShiftFields({ form, members }: { form: ReturnType<typeof useForm<ReturnType<typeof valuesOf>>>; members: Member[] | undefined }) {
  return (
    <>
      <PeopleSelect label="Дежурный" required options={members} {...form.field("userId")} />
      <DateRangeInput label="Первый и последний день" required min="2000-01-01" max="2099-12-31" value={{ from: form.values.from, to: form.values.to }} onChange={form.set} />
      <Checkbox label="Весь день" {...form.check("allDay")} />
      {!form.values.allDay && (
        <Row>
          <TimeInput label="С" required {...form.field("start")} />
          <TimeInput label="До" required {...form.field("end")} />
        </Row>
      )}
      <PeopleSelect
        label="Резервный"
        hint="Ему уйдёт вызов, если дежурный не ответит за 15 минут"
        placeholder="Не назначен"
        options={members?.filter((x) => x.id !== form.values.userId)}
        {...form.field("backup")}
      />
    </>
  );
}

/** `onClose` получает первый день, если дежурство добавили: календарь переходит к нему. */
export function NewShift({ team, members, from, userId, onClose }: { team: Id<"teams">; members: Member[]; from?: string; userId?: string; onClose: (from?: string) => void }) {
  const add = useMutation(api.shifts.add);
  const form = useForm(valuesOf({ from, userId }));
  const added = useRef<string>(undefined);
  return (
    <FormDialog
      title="Новое дежурство"
      submit="Назначить"
      onSubmit={async () => {
        const addResult = await add({ team, ...argsOf(form.values) });
        if (addResult.isErr()) return addResult;
        added.current = form.values.from;
      }}
      onClose={() => onClose(added.current)}
    >
      <ShiftFields form={form} members={members} />
    </FormDialog>
  );
}
