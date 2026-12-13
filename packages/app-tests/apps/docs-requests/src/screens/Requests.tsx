import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, EmojiIcon, Empty, List, ListItem, Badge, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { daysIn, period } from "../../shared/dates";
import { KINDS, STATUSES } from "../../shared/kinds";
import { ICONS, TONES } from "../looks";

export function RequestsScreen() {
  const requests = useQuery(api.requests.mine);
  const approvers = useQuery(api.approvers.list);
  const cancel = useMutation(api.requests.cancel);
  const resend = useMutation(api.requests.resend);

  if (requests?.length === 0) {
    return <Empty icon="clipboard-list" title="Заявок пока нет" action={<Button render={<Link to="/requests/new" />}>Подать первую</Button>} />;
  }

  const nameOf = (userId: string) => approvers?.find((a) => a.userId === userId)?.name ?? "сотрудник не из списка";

  return (
    <List label="Мои заявки">
      {requests?.map((r) => {
        const undelivered = r.status === "new" && r.undelivered;
        return (
          <ListItem
            key={r._id}
            start={<EmojiIcon emoji={ICONS[r.kind]} />}
            title={KINDS[r.kind]}
            badge={<Badge tone={TONES[r.status]}>{STATUSES[r.status]}</Badge>}
            description={`${period(r.startsOn, r.endsOn)}, дней: ${daysIn(r.startsOn, r.endsOn)}`}
            meta={
              <>
                Согласует {nameOf(r.approver)}
                {undelivered && <Text tone="red" size="sm">Бот не смог написать согласующему</Text>}
              </>
            }
            end={
              (r.status === "new" || r.status === "approved") && (
                <>
                  {undelivered && (
                    <Button size="sm" onClick={() => resend({ id: r._id })}>
                      Отправить ещё раз
                    </Button>
                  )}
                  <Button size="sm" onClick={() => cancel({ id: r._id })}>
                    Отозвать
                  </Button>
                </>
              )
            }
          />
        );
      })}
    </List>
  );
}
