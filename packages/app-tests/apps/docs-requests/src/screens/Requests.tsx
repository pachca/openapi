import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Badge, Button, EmojiIcon, Empty, List, ListItem, Loading, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { STATUSES, facts } from "../../shared/requests";
import { TONES, day, namesLine } from "../looks";
import { useNewRequest } from "../NewRequest";

export function RequestsScreen() {
  const requests = useQuery(api.requests.mine);
  const none = requests?.length === 0;
  const me = useQuery(api.people.me, none ? {} : "skip");
  const types = useQuery(api.types.list, none ? {} : "skip");
  const start = useNewRequest();
  const navigate = useNavigate();

  return (
    <>
      {requests === undefined || (none && (!me || !types)) ? (
        <Loading />
      ) : none ? (
        <Empty
          icon="clipboard-list"
          title="Заявок пока нет"
          description={
            types?.length
              ? "Выберите, что согласовать. Кому отправить заявку, приложение знает само"
              : me?.isAdmin
                ? "Настройте типовые заявки с согласующими: отпуск, закупку, доступ. Сотрудникам останется заполнить пару полей"
                : "Напишите, что согласовать, и выберите, кто решает"
          }
          actions={
            // Первый запуск: типов ещё нет, настраивает их администратор
            me?.isAdmin && !types?.length ? (
              <Button render={<Link to="/settings" />}>Настроить типы</Button>
            ) : (
              <Button onClick={() => start()}>Подать заявку</Button>
            )
          }
        />
      ) : (
        <List ariaLabel="Мои заявки">
          {requests.map((r) => (
            <ListItem
              key={r.id}
              start={<EmojiIcon emoji={r.emoji} />}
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
