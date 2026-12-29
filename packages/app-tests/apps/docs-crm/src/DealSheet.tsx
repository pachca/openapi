import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Avatar,
  Badge,
  Button,
  Divider,
  Dot,
  Empty,
  ExpandableText,
  Facts,
  Form,
  List,
  ListItem,
  Loading,
  Markdown,
  Menu,
  Person,
  Select,
  Sheet,
  Tabs,
  confirm,
  today,
} from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { LIMITS, OPEN_STAGES, STAGES, rubles } from "../shared/deals";
import { Comments } from "./Comments";
import { DealFields, useDealForm } from "./DealForm";
import { LostDialog } from "./LostDialog";
import { TONES, due, moment } from "./looks";

/** Панель сделки: поля, комментарии и история. Править может ответственный и руководитель продаж. */
export function DealSheet({ id, onClose }: { id: Id<"deals">; onClose: () => void }) {
  const dealResult = useQuery(api.deals.get, { id });
  const deal = dealResult?.isOk() ? dealResult.value : undefined;
  const move = useMutation(api.deals.move);
  const remove = useMutation(api.deals.remove);
  const commentsResult = useQuery(api.comments.list, { deal: id });
  const comments = commentsResult?.isOk() ? commentsResult.value : undefined;
  const comment = useMutation(api.comments.add);
  const { form, save, restart } = useDealForm(deal ?? undefined);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"info" | "comments" | "history">("info");
  const [losing, setLosing] = useState(false);

  if (dealResult && dealResult.isErr()) return <ErrorScreen error={dealResult.error} />;
  if (commentsResult && commentsResult.isErr()) return <ErrorScreen error={commentsResult.error} />;
  if (deal === undefined) {
    return (
      <Sheet title="Сделка" onClose={onClose}>
        <Loading />
      </Sheet>
    );
  }
  if (deal === null) {
    return (
      <Sheet title="Сделка" onClose={onClose}>
        <Empty icon="briefcase" title="Сделку удалили" description="Она пропала с доски у всех" />
      </Sheet>
    );
  }

  const ask = async () => {
    const yes = await confirm({ title: "Удаление сделки", text: `Сделка «${deal.company}» пропадёт у всех вместе с комментариями. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (!yes) return;
    const removeResult = await remove({ id });
    if (removeResult.isErr()) return removeResult;
    onClose();
  };
  const edit = () => {
    restart();
    setEditing(true);
  };
  const stages = Object.entries(STAGES).map(([value, label]) => ({ value, label, start: <Dot tone={TONES[value]} /> }));
  const when = deal.stepOn ? due(deal.stepOn, today()) : undefined;

  return (
    <Sheet
      title={editing ? "Редактирование сделки" : "Сделка"}
      description={editing ? undefined : `Создана ${new Date(deal._creationTime).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}`}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      heading={!editing && deal.company}
      actions={
        !editing &&
        deal.canEdit && (
          <>
            {/* Этап выбором под названием: для отказа сначала спросим причину */}
            <Select label="Этап" hideLabel value={deal.stage} onChange={(stage) => (stage === "lost" ? setLosing(true) : move({ id, stage }))} options={stages} />
            <Menu
              label="Действия со сделкой"
              items={[
                { label: "Редактировать", icon: "edit", onSelect: edit },
                { label: "Удалить сделку", icon: "trash", danger: true, onSelect: ask },
              ]}
            />
          </>
        )
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={save}>
          <DealFields form={form} lead={deal.lead} />
        </Form>
      ) : (
        <>
          {/* Вкладки сразу под названием: подробности сделки тоже вкладка, иначе комментарии уезжают далеко вниз */}
          <Tabs
            ariaLabel="Сделка"
            value={tab}
            onChange={setTab}
            items={[
              { value: "info", label: "Инфо" },
              { value: "comments", label: "Комментарии", count: deal.comments || undefined },
              { value: "history", label: "История" },
            ]}
          />
          {tab === "info" && (
            <>
            <Facts
              items={[
                // Кто может менять сделку, видит этап выбором под названием
                ...(deal.canEdit ? [] : [{ label: "Этап", icon: "circle-check" as const, value: <Badge tone={TONES[deal.stage]}>{STAGES[deal.stage]}</Badge> }]),
                { label: "Сумма", icon: "banknote", value: rubles(deal.sum) },
                // У закрытой сделки шага нет: у отказа вместо него причина
                ...(OPEN_STAGES.includes(deal.stage)
                  ? [
                      {
                        label: "Следующий шаг",
                        icon: "calendar" as const,
                        value: (deal.step || when) && (
                          <>
                            {deal.step}
                            {deal.step && when && ", "}
                            {when && (deal.step ? when.toLowerCase() : when)}
                          </>
                        ),
                      },
                    ]
                  : []),
                ...(deal.stage === "lost" && deal.reason ? [{ label: "Причина отказа", value: deal.reason }] : []),
              ]}
            />
            <Divider />
            <Facts
              items={[
                { label: "Контакт", icon: "user", value: deal.contact },
                { label: "Почта", icon: "mail", value: deal.email, copy: true },
                { label: "Телефон", icon: "phone", value: deal.phone, copy: true },
                { label: "Ответственный", value: <Person name={deal.ownerName} src={deal.ownerPhoto} /> },
                ...(deal.notes ? [{ label: "Заметки", value: <ExpandableText lines={4}><Markdown text={deal.notes} /></ExpandableText> }] : []),
              ]}
            />
            </>
          )}
          {tab === "comments" && <Comments data={comments} placeholder="Комментарий к сделке" maxLength={LIMITS.comment} onSend={(text) => comment({ deal: id, text })} />}
          {tab === "history" && (
            <List ariaLabel="История сделки" plain>
              {deal.history.map((h) => (
                <ListItem key={h._id} start={<Avatar name={h.authorName} src={h.authorPhoto} size={28} />} title={h.text} description={`${moment(h.at)} · ${h.authorName}`} />
              ))}
            </List>
          )}
        </>
      )}
      {losing && <LostDialog id={id} onClose={() => setLosing(false)} />}
    </Sheet>
  );
}
