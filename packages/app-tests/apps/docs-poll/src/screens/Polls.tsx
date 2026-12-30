import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, AvatarGroup, Badge, BarList, Button, Card, Empty, Grid, Heading, Loading, Page, Progress, Row, Stack, Tabs, Text } from "@pachca/app-react/ui";
import { Link } from "@tanstack/react-router";
import { api } from "../../_generated/api";
import { term, useNow } from "../time";

type Tab = "open" | "closed" | "mine";
type Item = NonNullable<(typeof api.polls.list)["_return"]>[number];

const EMPTY: Record<Tab, { title: string; description: string }> = {
  open: { title: "Сейчас никого не спрашивают", description: "Задайте команде вопрос: куда поехать, что делать первым, когда созвон" },
  closed: { title: "Завершённых опросов нет", description: "Опрос попадает сюда, когда выходит срок или его завершает автор" },
  mine: { title: "Вы ещё не спрашивали", description: "Свой опрос может создать любой сотрудник" },
};

/** Опрос на карточке: вопрос, варианты как их видит сотрудник, явка делениями и срок. */
function PollCard({ poll, now }: { poll: Item; now: number }) {
  // У викторины отмечен правильный ответ, у завершённого опроса победитель
  const best = poll.closed && !poll.quiz ? Math.max(0, ...poll.options.map((o) => o.votes ?? 0)) : 0;
  const kind = poll.quiz ? "викторина" : poll.anonymous ? "анонимно" : poll.multiple ? "несколько ответов" : undefined;
  const chip = term(poll, now);
  return (
    <Card
      title={poll.question}
      description={
        <Text as="span" tone="muted" size="sm" lines={1}>
          {[poll.mine ? "Ваш опрос" : poll.author, kind].filter(Boolean).join(" · ")}
        </Text>
      }
      render={<Link to="/polls/$id" params={{ id: String(poll.id) }} />}
    >
      <BarList
        ariaLabel="Варианты ответа"
        total={poll.showResults ? Math.max(poll.voters, 1) : undefined}
        max={4}
        moreLabel={(count) => `и ещё ${count}`}
        items={poll.options.map((o, i) => {
          const leads = best > 0 && o.votes === best;
          return {
            label: o.label || `Вариант ${i + 1}`,
            value: o.votes,
            icon: o.right ? ("circle-check" as const) : leads ? ("trophy" as const) : o.mine ? ("check" as const) : undefined,
            tone: o.right ? ("green" as const) : leads ? ("yellow" as const) : o.mine ? ("blue" as const) : ("gray" as const),
          };
        })}
      />
      <Stack gap={8}>
        <Progress segments value={poll.voters} max={Math.max(poll.audience, 1)} ariaLabel="Сколько участников ответило" />
        <Row justify="between" gap={8}>
          <Row gap={8} wrap={false}>
            {poll.faces.length > 0 && <AvatarGroup people={poll.faces} max={3} size={20} />}
            <Text tone="muted" size="sm">
              {poll.voters === 0 ? "Пока никто не ответил" : `Ответили ${poll.voters} из ${poll.audience}`}
            </Text>
          </Row>
          {chip && (
            <Badge tone={chip.tone} icon={chip.icon}>
              {chip.text}
            </Badge>
          )}
        </Row>
      </Stack>
    </Card>
  );
}

const Cards = ({ polls, now }: { polls: Item[]; now: number }) => (
  <Grid min={300}>
    {polls.map((poll) => (
      <PollCard key={poll.id} poll={poll} now={now} />
    ))}
  </Grid>
);

export function PollsScreen() {
  const pollsResult = useQuery(api.polls.list);
  const [tab, setTab] = useState<Tab>("open");
  const now = useNow();

  // Сначала ближайший срок, потом свежие
  if (pollsResult && pollsResult.isErr()) return <ErrorScreen error={pollsResult.error} />;
  const polls = pollsResult?.value;
  const soon = (a: Item, b: Item) => (a.closesAt ?? Infinity) - (b.closesAt ?? Infinity) || b.created - a.created;
  const open = (polls?.filter((p) => !p.closed) ?? []).sort(soon);
  const asked = open.filter((p) => p.canVote && !p.voted);
  const rest = open.filter((p) => !p.canVote || p.voted);
  const shown = tab === "open" ? open : (polls?.filter((p) => (tab === "mine" ? p.mine : p.closed)) ?? []);

  const create = (
    <Button variant="primary" narrowIcon="plus" render={<Link to="/new" />}>
      Новый опрос
    </Button>
  );

  return (
    <Page
      title="Опросы"
      tabs={
        <Tabs
          ariaLabel="Какие опросы показать"
          value={tab}
          onChange={setTab}
          items={[
            { value: "open", label: "Активные", count: asked.length || undefined },
            { value: "closed", label: "Завершённые" },
            { value: "mine", label: "Мои" },
          ]}
        />
      }
      actions={create}
    >
      {polls === undefined ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty icon="chart-column" title={EMPTY[tab].title} description={EMPTY[tab].description} actions={tab === "closed" ? undefined : create} />
      ) : tab !== "open" ? (
        <Cards polls={shown} now={now} />
      ) : (
        <>
          {asked.length > 0 && (
            <>
              <Heading level={3}>Ждут вашего голоса</Heading>
              <Cards polls={asked} now={now} />
            </>
          )}
          {rest.length > 0 && (
            <>
              {asked.length > 0 && <Heading level={3}>{rest.every((p) => p.voted) ? "Вы ответили" : "Остальные опросы"}</Heading>}
              <Cards polls={rest} now={now} />
            </>
          )}
        </>
      )}
    </Page>
  );
}
