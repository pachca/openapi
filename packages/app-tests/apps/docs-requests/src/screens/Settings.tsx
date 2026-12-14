import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Badge, Button, Card, EmojiIcon, Empty, FormDialog, Icon, Input, List, ListItem, Loading, Page, SettingsRow, Switch, Text, Segments, useForm } from "@pachca/app-react/ui";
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
        const id = await create(form.values);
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
  const me = useQuery(api.people.me);
  const types = useQuery(api.types.list, me?.isAdmin ? { manage: true } : "skip");
  const settings = useQuery(api.settings.get);
  const digest = useQuery(api.digest.status, me?.isAdmin ? {} : "skip");
  const seed = useMutation(api.types.seed);
  const setCustom = useMutation(api.settings.setCustom);
  const toggle = useMutation(api.digest.toggle);
  const [adding, setAdding] = useState(false);

  if (me?.isAdmin === false) return <Empty icon="lock" title="Настройки меняет администратор пространства" />;
  if (types === undefined || settings === undefined || digest === undefined) return <Loading />;

  return (
    <Page width="narrow">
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
        <SettingsRow title="Утренняя сводка" description="По будням в 10:00 бот напоминает согласующим о заявках без решения">
          <Switch label="Утренняя сводка" checked={digest.on} onChange={(on) => saved(toggle({ on }))} />
        </SettingsRow>
      </Card>
      {adding && <NewType onClose={() => setAdding(false)} />}
    </Page>
  );
}
