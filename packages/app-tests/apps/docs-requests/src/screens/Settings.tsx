import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Badge, Button, Card, EmojiIcon, Empty, FormDialog, Icon, Input, List, ListItem, Loading, Page, SettingsRow, Switch, Text, Segments, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { EMOJIS, LIMITS, routeLine } from "../../shared/requests";
import { saved } from "../saved";

/** Значок выбирают из готовых: ряд чипов вместо поля, в которое эмодзи пришлось бы вставлять. */
export const emojiOptions = EMOJIS.map((emoji) => ({ value: emoji, label: emoji }));

function NewType({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.types.create);
  const navigate = useNavigate();
  const form = useForm({ title: "", emoji: EMOJIS[0]! });
  return (
    <FormDialog
      title="Новый тип заявки"
      submit="Создать"
      onClose={onClose}
      onSubmit={async () => {
        const idResult = await create(form.values);
        if (idResult.isErr()) return idResult;
        const id = idResult.value;
        // Согласующих и поля назначают на экране типа: до этого сотрудники его не видят
        await navigate({ to: "/settings/types/$id", params: { id: String(id) } });
      }}
    >
      <Input label="Название" required autoFocus maxLength={LIMITS.title} placeholder="Командировка" {...form.field("title")} />
      <Segments variant="chips" label="Значок" options={emojiOptions} {...form.field("emoji")} />
    </FormDialog>
  );
}

/** Настройки приложения: строка `SettingsRow` на каждую настройку, изменение сохраняется сразу, и об этом говорит уведомление. */
export function SettingsScreen() {
  const meResult = useQuery(api.people.me);
  const me = meResult?.isOk() ? meResult.value : undefined;
  const typesResult = useQuery(api.types.list, me?.manager ? { manage: true } : "skip");
  const types = typesResult?.isOk() ? typesResult.value : undefined;
  const settingsResult = useQuery(api.settings.get);
  const settings = settingsResult?.isOk() ? settingsResult.value : undefined;
  const seed = useMutation(api.types.seed);
  const setCustom = useMutation(api.settings.setCustom);
  const [adding, setAdding] = useState(false);

  // Экран настроек под разделом: стрелка «Назад» ведёт к заявкам, открывает его кнопка «Настройки» у аудитории «Ведут заявки»
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (typesResult && typesResult.isErr()) return <ErrorScreen error={typesResult.error} />;
  if (settingsResult && settingsResult.isErr()) return <ErrorScreen error={settingsResult.error} />;
  const page = (children: ReactNode) => (
    <Page width="narrow" title="Настройки" back={<Link to="/requests" />}>
      {children}
    </Page>
  );
  if (me?.manager === false) return page(<Empty icon="lock" title="Настройки меняют те, кто ведёт заявки" />);
  if (types === undefined || settings === undefined) return page(<Loading />);

  return (
    <Page width="narrow" title="Настройки" back={<Link to="/requests" />}>
      <Card
        title="Типовые заявки"
        description="Сотрудник выбирает тип и заполняет пару полей. Кому отправить заявку, приложение знает само"
        actions={
          <Button icon="plus" onClick={() => setAdding(true)}>
            Тип
          </Button>
        }
      >
        {types.length === 0 && (
          <Empty
            icon="clipboard-list"
            title="Типов пока нет"
            description="Начните с готовых: отпуск, отгул, удалённая работа, командировка, закупка и доступ. Останется назначить согласующих"
            actions={<Button onClick={() => seed({})}>Добавить готовые типы</Button>}
          />
        )}
        {types.length > 0 && (
          <List ariaLabel="Типы заявок" plain>
            {types.map((t) => (
              <ListItem
                key={t.id}
                start={<EmojiIcon emoji={t.emoji} />}
                title={t.title}
                badge={t.hidden && <Badge>Скрыт</Badge>}
                description={
                  t.approvers.length === 0 ? (
                    <Text as="span" tone="red">
                      Нет согласующих: сотрудники тип не видят
                    </Text>
                  ) : (
                    routeLine(t.mode, t.approvers.map((a) => a.name))
                  )
                }
                end={<Icon name="chevron-right" />}
                render={<Link to="/settings/types/$id" params={{ id: String(t.id) }} />}
              />
            ))}
          </List>
        )}
      </Card>
      <Card title="Общие">
        <SettingsRow title="Свои заявки" description="Сотрудник может подать заявку без типа: сам пишет, что согласовать, и выбирает согласующих">
          <Switch label="Свои заявки" checked={settings.custom} onChange={(on) => saved(setCustom({ on }))} />
        </SettingsRow>
      </Card>
      {adding && <NewType onClose={() => setAdding(false)} />}
    </Page>
  );
}
