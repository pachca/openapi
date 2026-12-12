import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { AvatarGroup, Button, Card, Empty, Heading, Icon, Loading, Page, Stack, Stat, Badge, Text, Toolbar } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { today, until } from "../../shared/dates";
import { useMe } from "../useMe";
import { NewPoll } from "./NewPoll";

const COUNT = ["", "Один коллега ещё не ответил", "Двое коллег ещё не ответили", "Трое коллег ещё не ответили", "Четверо коллег ещё не ответили"];

export function Poll() {
  const me = useMe();
  const poll = useQuery(api.polls.current);
  const vote = useMutation(api.polls.vote);
  const remind = useMutation(api.polls.remind);
  const [adding, setAdding] = useState(false);

  if (me === undefined || poll === undefined) return <Page><Loading /></Page>;
  const closed = poll !== null && poll.closesOn < today();

  return (
    <Page>
      <Toolbar actions={me.isAdmin && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Вопрос</Button>}>
        {poll && <Badge tone={closed ? "gray" : "blue"}>{closed ? "Опрос завершён" : `Опрос открыт ${until(poll.closesOn, today())}`}</Badge>}
      </Toolbar>
      {poll === null ? (
        <Empty icon="chart-column" title="Опросов пока нет" description={me.isAdmin ? "Задайте коллегам первый вопрос" : "Вопрос задаёт администратор пространства"} />
      ) : (
        <div className="poll">
          <Card>
            <Stack gap={4}>
              <Heading level={1}>{poll.question}</Heading>
              <Text tone="muted" size="sm">Можно выбрать один вариант</Text>
            </Stack>
            <Stack gap={8}>
              {poll.options.map((option) => (
                <Option key={option.id} option={option} total={poll.total} disabled={closed} onVote={() => vote({ option: option.id })} />
              ))}
            </Stack>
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
        </div>
      )}
      {adding && <NewPoll onClose={() => setAdding(false)} />}
    </Page>
  );
}

type OptionProps = {
  option: { id: Id<"options">; label: string; votes: number; voters: string[]; mine: boolean };
  total: number;
  disabled: boolean;
  onVote: () => Promise<unknown>;
};

function Option({ option, total, disabled, onVote }: OptionProps) {
  const percent = total ? Math.round((option.votes / total) * 100) : 0;
  return (
    <Button className="option" wide aria-pressed={option.mine} disabled={disabled} onClick={onVote}>
      <i className="bar" style={{ width: `${percent}%` }} />
      <span className="mark">{option.mine && <Icon name="check" size={14} />}</span>
      <span className="label">
        {option.label}
        {option.mine && <small>Ваш голос</small>}
      </span>
      <AvatarGroup className="voters" people={option.voters.map((name) => ({ name }))} />
      <span className="percent">{percent}%</span>
    </Button>
  );
}
