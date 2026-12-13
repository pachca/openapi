import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Badge, Button, Card, Empty, Heading, Loading, Page, Poll, Stack, Stat, Text, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { today, until } from "../../shared/dates";
import { useMe } from "../useMe";
import { NewPoll } from "./NewPoll";

const COUNT = ["", "Один коллега ещё не ответил", "Двое коллег ещё не ответили", "Трое коллег ещё не ответили", "Четверо коллег ещё не ответили"];

export function PollScreen() {
  const me = useMe();
  const poll = useQuery(api.polls.current);
  const vote = useMutation(api.polls.vote);
  const remind = useMutation(api.polls.remind);
  const [adding, setAdding] = useState(false);

  if (me === undefined || poll === undefined) return <Page width="narrow"><Loading /></Page>;
  const closed = poll !== null && poll.closesOn < today();

  return (
    <Page width="narrow">
      <Toolbar actions={me.isAdmin && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Вопрос</Button>}>
        {poll && <Badge tone={closed ? "gray" : "blue"}>{closed ? "Опрос завершён" : `Опрос открыт ${until(poll.closesOn, today())}`}</Badge>}
      </Toolbar>
      {poll === null ? (
        <Empty icon="chart-column" title="Опросов пока нет" description={me.isAdmin ? "Задайте коллегам первый вопрос" : "Вопрос задаёт администратор пространства"} />
      ) : (
        <>
          <Card>
            <Stack gap={4}>
              <Heading level={1}>{poll.question}</Heading>
              <Text tone="muted" size="sm">Можно выбрать один вариант</Text>
            </Stack>
            <Poll
              label={poll.question}
              value={poll.options.find((o) => o.mine)?.id}
              total={poll.total}
              disabled={closed}
              onChange={(option) => vote({ option })}
              options={poll.options.map((o) => ({ value: o.id, label: o.label, votes: o.votes, voters: o.voters.map((name) => ({ name })) }))}
            />
          </Card>
          <Card>
            <Stat
              label="Участие"
              value={`${poll.total} из ${poll.total + poll.waiting}`}
              hint={poll.waiting === 0 ? "Ответили все" : (COUNT[poll.waiting] ?? `Ещё не ответили: ${poll.waiting}`)}
              progress={{ value: poll.total, max: poll.total + poll.waiting }}
            />
            {poll.canRemind && poll.waiting > 0 && !closed && (
              <Button wide disabled={poll.remindedOn === today()} onClick={() => remind({ id: poll.id })}>
                {poll.remindedOn === today() ? "Сегодня напомнили" : "Напомнить"}
              </Button>
            )}
          </Card>
        </>
      )}
      {adding && <NewPoll onClose={() => setAdding(false)} />}
    </Page>
  );
}
