import { Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Badge, Button, EmojiIcon, Empty, List, ListItem, Loading, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { STATUSES, facts } from "../../shared/requests";
import { TONES, day, namesLine } from "../looks";
import { useNewRequest } from "../NewRequest";

export function RequestsScreen() {
  const requests = useQuery(api.requests.mine);
  const start = useNewRequest();
  const navigate = useNavigate();

  return (
    <>
      {requests === undefined ? (
        <Loading />
      ) : requests.length === 0 ? (
        <Empty
          icon="clipboard-list"
          title="Заявок пока нет"
          description="Выберите, что согласовать: отпуск, закупку, доступ. Кому отправить заявку, приложение знает само"
          actions={<Button onClick={() => start()}>Подать заявку</Button>}
        />
      ) : (
        <List ariaLabel="Мои заявки">
          {requests.map((r) => (
            <ListItem
              key={r.id}
              start={<EmojiIcon emoji={r.emoji} size={36} />}
              title={r.title}
              badge={<Badge tone={TONES[r.status]}>{STATUSES[r.status]}</Badge>}
              description={[facts(r), r.text].filter(Boolean).join(" · ")}
              meta={
                r.status !== "pending" ? (
                  day(r.closedAt ?? r.created)
                ) : r.undelivered ? (
                  <Text tone="red" size="sm">
                    Бот не смог написать согласующему
                  </Text>
                ) : (
                  `Ждёт: ${namesLine(r.waits)}`
                )
              }
              onClick={() => navigate({ to: "/requests/$id", params: { id: String(r.id) } })}
            />
          ))}
        </List>
      )}
      <Outlet />
    </>
  );
}
