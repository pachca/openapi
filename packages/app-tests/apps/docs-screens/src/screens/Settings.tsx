import { useState } from "react";
import { useAction, useMutation, useQuery } from "@pachca/app-react";
import {
  Avatar,
  Button,
  Card,
  Dialog,
  Empty,
  Form,
  IconButton,
  Input,
  List,
  ListItem,
  Loading,
  Page,
  SettingsRow,
  Switch,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function SettingsScreen() {
  const me = useQuery(api.people.me);
  const settings = useQuery(api.settings.get, me?.isAdmin ? {} : "skip");
  const setNotify = useMutation(api.settings.setNotify);
  const remove = useMutation(api.settings.removeWatcher);
  const [adding, setAdding] = useState(false);

  if (me?.isAdmin === false) return <Empty icon="lock" title="Настройки меняет администратор пространства" />;
  if (settings === undefined) return <Loading />;

  return (
    <Page width="narrow">
      <Card title="Уведомления">
        <SettingsRow title="Новая запись" description="Бот пишет о ней в личные сообщения">
          <Switch label="Новая запись" checked={settings.notify} onChange={(on) => setNotify({ on })} />
        </SettingsRow>
      </Card>
      <Card
        title="Кто получает уведомления"
        actions={
          <Button size="sm" icon="plus" onClick={() => setAdding(true)}>
            Сотрудник
          </Button>
        }
      >
        <List label="Кто получает уведомления" empty="Пока никого">
          {settings.watchers.map((w) => (
            <ListItem
              key={w._id}
              title={w.name}
              start={<Avatar name={w.name} />}
              end={<IconButton icon="x" label="Убрать" onClick={() => remove({ id: w._id })} />}
            />
          ))}
        </List>
      </Card>
      {adding && <AddWatcher onClose={() => setAdding(false)} />}
    </Page>
  );
}

function AddWatcher({ onClose }: { onClose: () => void }) {
  const search = useAction(api.settings.search);
  const add = useAction(api.settings.addWatcher);
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ userId: string; name: string; title: string }[]>();

  const choose = async (userId: string) => {
    await add({ userId });
    onClose();
  };

  return (
    <Dialog title="Добавить сотрудника" onClose={onClose}>
      <Form inline submit="Найти" onSubmit={async () => setFound(await search({ text }))}>
        <Input label="Имя, фамилия или отдел" required value={text} onChange={setText} />
      </Form>
      {found && (
        <List label="Найденные сотрудники" empty="Никого не нашли">
          {found.map((u) => (
            <ListItem
              key={u.userId}
              title={u.name}
              description={u.title}
              start={<Avatar name={u.name} />}
              end={
                <Button size="sm" onClick={() => choose(u.userId)}>
                  Добавить
                </Button>
              }
            />
          ))}
        </List>
      )}
    </Dialog>
  );
}
