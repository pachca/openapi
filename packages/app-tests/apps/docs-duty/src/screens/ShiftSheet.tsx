import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Banner, Button, confirm, Facts, Form, FormDialog, Heading, Icon, List, ListItem, Loading, Menu, Person, Row, Sheet, Textarea, today, toast, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { hoursName, periodName } from "../../shared/shifts";
import { argsOf, ShiftFields, valuesOf, type Member } from "./ShiftForm";

type Props = { id: Id<"shifts">; me: string; coordinator: boolean; members: Member[] | undefined; onClose: () => void };

const DAYS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "день", few: "дня" };
const daysName = (days: number) => `${days} ${DAYS[new Intl.PluralRules("ru").select(days)] ?? "дней"}`;
const dateName = (at: number) => new Date(at).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

/** Панель дежурства: кто дежурит, резервный и история замен. Дежурный просит замену, коллега берёт её, координатор правит. */
export function ShiftSheet({ id, me, coordinator, members, onClose }: Props) {
  const shiftResult = useQuery(api.shifts.get, { id });
  const shift = shiftResult?.isOk() ? shiftResult.value : undefined;
  const historyResult = useQuery(api.shifts.history, { shift: id });
  const update = useMutation(api.shifts.update);
  const remove = useMutation(api.shifts.remove);
  const take = useMutation(api.swaps.take);
  const cancel = useMutation(api.swaps.cancel);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const form = useForm(valuesOf({}));

  if (shiftResult && shiftResult.isErr()) return <ErrorScreen error={shiftResult.error} />;
  if (historyResult && historyResult.isErr()) return <ErrorScreen error={historyResult.error} />;
  const history = historyResult?.value;
  if (shift === undefined) {
    return (
      <Sheet title="Дежурство" onClose={onClose}>
        <Loading />
      </Sheet>
    );
  }
  // Дежурство удалили, пока панель была открыта
  if (shift === null) return null;

  const own = shift.userId === me;
  const past = shift.to < today();
  const period = periodName(shift.from, shift.to);

  const edit = () => {
    form.reset(valuesOf(shift));
    setEditing(true);
  };
  const drop = async () => {
    const text = `Дежурство ${shift.name}, ${period}, пропадёт из графика вместе с историей замен. Действие нельзя отменить.`;
    if (await confirm({ title: "Удаление дежурства", text, confirm: "Удалить", danger: true })) return remove({ id });
  };
  const takeOver = async () => {
    const text = `${period} в команде «${shift.teamName}» будете дежурить вы. ${shift.name} узнает об этом от бота.`;
    if (!(await confirm({ title: "Взять дежурство", text, confirm: "Возьму" }))) return;
    const takeResult = await take({ id: shift.swap!._id });
    if (takeResult.isErr()) return takeResult;
    toast("Дежурство теперь ваше", { tone: "success" });
  };

  const main = own ? (
    !past &&
    (shift.swap ? (
      <Button icon="x" onClick={() => cancel({ id: shift.swap!._id })}>
        Отозвать просьбу
      </Button>
    ) : (
      <Button icon="refresh-cw" onClick={() => setAsking(true)}>
        Попросить замену
      </Button>
    ))
  ) : shift.swap && !past ? (
    <Button variant="primary" icon="hand" onClick={takeOver}>
      Возьму дежурство
    </Button>
  ) : (
    // Откроется профиль сотрудника в Пачке, из него пишут в личные сообщения
    <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${shift.userId}`}>
      Написать
    </Button>
  );

  return (
    <Sheet
      title={editing ? "Редактирование дежурства" : "Дежурство"}
      description={!editing && shift.teamName}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      media={!editing && <Avatar name={shift.name} src={shift.photo} decorative />}
      heading={!editing && shift.name}
      headingDescription={!editing && `${period} · ${daysName(daysIn(shift.from, shift.to))} · ${hoursName(shift)}`}
      actions={
        !editing && (
          <>
            {main}
            {coordinator && (
              <Menu
                label="Действия с дежурством"
                items={[
                  { label: "Редактировать", icon: "edit", onSelect: edit },
                  { label: "Удалить", icon: "trash", danger: true, onSelect: drop },
                ]}
              />
            )}
          </>
        )
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={() => update({ id, ...argsOf(form.values) })}>
          <ShiftFields form={form} members={members} />
        </Form>
      ) : (
        <>
          {shift.swap && (
            <Banner tone="yellow" icon="refresh-cw" title={own ? "Вы ищете замену" : "Ищет замену"}>
              {shift.swap.reason ?? "Без причины"}
            </Banner>
          )}
          <Facts items={[{ label: "Резервный", value: shift.backupName ? <Person name={shift.backupName} src={shift.backupPhoto} /> : "Не назначен" }]} />
          {/* Замен у дежурства одна-две: без них блока нет совсем. Строка от аватара того, кто отдал, к аватару того, кто взял */}
          {history && history.length > 0 && (
            <>
              <Heading>История замен</Heading>
              <List ariaLabel="История замен">
                {history.map((x) => (
                  <ListItem
                    key={x._id}
                    start={
                      <Row gap={4} align="center">
                        <Avatar name={x.from} src={x.fromPhoto} size={28} decorative />
                        <Icon name="arrow-right" size={16} />
                        <Avatar name={x.to} src={x.photo} size={28} decorative />
                      </Row>
                    }
                    title={`${x.from} → ${x.to}`}
                    description={x.reason}
                    meta={dateName(x.at)}
                  />
                ))}
              </List>
            </>
          )}
        </>
      )}
      {asking && <AskSwap shift={id} period={period} onClose={() => setAsking(false)} />}
    </Sheet>
  );
}

function AskSwap({ shift, period, onClose }: { shift: Id<"shifts">; period: string; onClose: () => void }) {
  const ask = useMutation(api.swaps.ask);
  const form = useForm({ reason: "" });
  return (
    <FormDialog
      title="Попросить замену"
      submit="Попросить"
      onSubmit={async () => {
        const askResult = await ask({ shift, reason: form.values.reason });
        if (askResult.isErr()) return askResult;
        toast("Коллеги по команде увидят просьбу", { tone: "success" });
      }}
      onClose={onClose}
    >
      <Textarea label="Почему" rows={2} maxLength={300} hint={`Дежурство ${period} заберёт первый, кто согласится`} {...form.field("reason")} />
    </FormDialog>
  );
}
