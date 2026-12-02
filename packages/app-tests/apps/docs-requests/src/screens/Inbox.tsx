import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Button, Card, Empty, Loading, Row, Stack, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { daysIn, period } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";

export function InboxScreen() {
  const requests = useQuery(api.requests.inbox);
  const decide = useMutation(api.requests.decide);

  if (requests === undefined) return <Loading />;
  if (requests.length === 0) return <Empty icon="clipboard-check" title="Заявок на согласование нет" />;

  return (
    <Stack gap={12}>
      {requests.map(({ _id: id, authorName = "Сотрудник", kind, startsOn, endsOn, comment }) => (
        <Card key={id}>
          <Row gap={12} align="start">
            <Avatar name={authorName} decorative />
            <Stack gap={4}>
              <Text strong>{authorName}</Text>
              <Text>
                {KINDS[kind]}, {period(startsOn, endsOn)}, дней: {daysIn(startsOn, endsOn)}
              </Text>
              {comment && <Text tone="muted">{comment}</Text>}
            </Stack>
            <Row>
              <Button variant="primary" size="sm" onClick={() => decide({ id, approve: true })}>
                Согласовать
              </Button>
              <Button size="sm" onClick={() => decide({ id, approve: false })}>
                Отклонить
              </Button>
            </Row>
          </Row>
        </Card>
      ))}
    </Stack>
  );
}
