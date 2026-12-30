import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Divider, Dot, Facts, Form, Menu, Person, Select, Sheet, Tabs, confirm } from "@pachca/app-react/ui";
import type { FileId, Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, LIMITS, type Stage } from "../../shared/board";
import { Comments } from "../Comments";
import { rubles } from "../money";
import { Invoice } from "./Invoice";
import { RequestFields, useRequestForm } from "./RequestForm";

type Props = {
  request: { _id: Id<"requests">; _creationTime: number; title: string; sum: number; category: string; comment?: string; status: string; chat?: number; author: string; invoice?: FileId; authorName: string; authorPhoto?: string };
  me: { id: string };
  /** Этапы доски по порядку: название статуса заявки */
  stages: Stage[];
  onAuthor: () => void;
  onClose: () => void;
};

export function Details({ request, me, stages, onAuthor, onClose }: Props) {
  const remove = useMutation(api.requests.remove);
  const move = useMutation(api.requests.move);
  const commentsResult = useQuery(api.comments.list, { request: request._id });
  const comments = commentsResult?.isOk() ? commentsResult.value : undefined;
  const comment = useMutation(api.comments.add);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("about");
  const { form, save, restart } = useRequestForm(request);
  if (commentsResult && commentsResult.isErr()) return <ErrorScreen error={commentsResult.error} />;
  const category = CATEGORIES[request.category];

  const ask = async () => {
    const yes = await confirm({ title: "Удаление заявки", text: `Заявка «${request.title}» пропадёт у всех. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) return remove({ id: request._id });
  };
  const edit = () => {
    restart();
    setEditing(true);
  };

  return (
    <Sheet
      title={editing ? "Редактирование заявки" : "Заявка"}
      description={editing ? undefined : `#${request._id} · подана ${new Date(request._creationTime).toLocaleDateString("ru-RU")}`}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      heading={!editing && request.title}
      actions={
        !editing && (
          <>
            {/* Под названием этап выбором, чат заявки и меню с правкой и удалением */}
            <Select label="Этап" hideLabel value={request.status} onChange={(status) => move({ id: request._id, status })} options={stages.map((s) => ({ value: s.key, label: s.name, start: <Dot color={s.color} /> }))} />
            {request.chat && (
              <Button icon="message-circle" href={`https://app.pachca.com/chats/${request.chat}`}>
                Заявка в чате
              </Button>
            )}
            <Menu
              label="Действия с заявкой"
              items={[
                { label: "Редактировать", icon: "edit", onSelect: edit },
                { label: "Удалить", icon: "trash", danger: true, onSelect: ask },
              ]}
            />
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
          <Tabs
            ariaLabel="Заявка"
            value={tab}
            onChange={setTab}
            items={[
              { value: "about", label: "Инфо" },
              { value: "comments", label: "Комментарии", count: comments?.comments.length || undefined },
            ]}
          />
          {tab === "about" ? (
            <>
              <Facts
                items={[
                  { label: "Сумма", icon: "banknote", value: rubles(request.sum) },
                  { label: "Категория", icon: "tag", value: category?.name ?? request.category },
                ]}
              />
              <Divider />
              <Facts
                items={[
                  { label: "Автор", value: <Person name={request.authorName} src={request.authorPhoto} onClick={onAuthor} /> },
                  ...(request.comment ? [{ label: "Пояснение", value: request.comment }] : []),
                ]}
              />
              <Invoice request={request} canAttach canRemove />
            </>
          ) : (
            <Comments data={comments} placeholder="Комментарий к заявке" maxLength={LIMITS.comment} onSend={(text) => comment({ request: request._id, text })} />
          )}
        </>
      )}
    </Sheet>
  );
}
