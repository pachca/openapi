import { useAction, useConnector } from "@pachca/app-react";
import { Banner, Button, Card, List, ListItem } from "@pachca/app-react/ui";
import { useState } from "react";
import { api } from "../_generated/api";

export function Tracker() {
  const tracker = useConnector("tracker");
  const issues = useAction(api.tracker.issues);
  const [found, setFound] = useState<{ id: string; title: string }[]>();

  if (tracker.status === "loading") return null;
  if (tracker.status === "unconfigured") return <Banner tone="yellow">Администратор ещё не настроил вход в трекер</Banner>;
  if (tracker.status === "error") return <Banner tone="red">{tracker.error?.message}</Banner>;

  return (
    <Card title="Задачи в трекере">
      {tracker.status === "disconnected" ? (
        // Окно трекера открывает только клик человека, поэтому адрес входа показан ссылкой
        tracker.url ? (
          <a href={tracker.url} target="_blank" rel="noreferrer">Открыть трекер и разрешить доступ</a>
        ) : (
          <Button onClick={tracker.prepare}>Войти в трекер</Button>
        )
      ) : (
        <>
          <Button onClick={async () => setFound(await issues({}))}>Мои задачи</Button>
          <Button variant="ghost" onClick={tracker.disconnect}>Выйти из трекера</Button>
        </>
      )}
      {found && <List label="Задачи">{found.map((i) => <ListItem key={i.id} title={i.title} />)}</List>}
    </Card>
  );
}
