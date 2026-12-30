import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Badge,
  Banner,
  BarList,
  Button,
  Card,
  confirm,
  Facts,
  Grid,
  Heading,

  LineChart,
  Loading,
  Markdown,
  Menu,
  Page,
  Person,
  Poll,
  Row,
  Split,
  Stack,
  Stat,
  Text,
  toast,
  Segments,
} from "@pachca/app-react/ui";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import type { Id } from "@pachca/app-sdk/server";
import { api } from "../../_generated/api";
import { count } from "../../shared/words";
import { LIMITS } from "../../shared/limits";
import { deadline, moment, term, useNow } from "../time";
import { Deadline } from "./Deadline";
import { Share } from "./Share";

type Data = NonNullable<(typeof api.polls.get)["_return"]>;
type View = "answers" | "tags" | "days";

const votes = (n: number) => count(n, "голос", "голоса", "голосов");
/** Кого ждём: «троих», кому напомнить: «троим». */
const WHOM = ["", "одного", "двоих", "троих", "четверых"];
const TO = ["", "одному", "двоим", "троим", "четверым"];
const waitFor = (n: number) => WHOM[n] ?? count(n, "участника", "участников", "участников");
const remindTo = (n: number) => TO[n] ?? count(n, "участнику", "участникам", "участникам");

/** Итог словами: кто победил, верно ли ответил сотрудник. */
function Verdict({ poll, names }: { poll: Data; names: string[] }) {
  if (poll.quiz) {
    const right = names.filter((_, i) => poll.options[i]!.correct);
    if (right.length === 0) return null; // правильный ответ ещё скрыт
    const score = poll.answeredRight !== undefined && poll.voters > 0 ? `Верно ответили ${poll.answeredRight} из ${poll.voters}.` : "";
    // Пояснение автора стоит перед счётом: сначала почему ответ такой, потом как справились остальные
    const why = poll.explanation && (/[.!?…]$/.test(poll.explanation) ? poll.explanation : `${poll.explanation}.`);
    const body = [why, score].filter(Boolean).join(" ");
    // Значков у итога викторины нет: верный и неверный ответ уже отмечены в самих вариантах
    if (poll.mine.length === 0) {
      return (
        <Banner icon={false} title={`Правильный ответ: ${right.join(", ")}`}>
          {body}
        </Banner>
      );
    }
    const correct = poll.options.every((o) => !!o.correct === poll.mine.includes(o.id));
    return correct ? (
      <Banner tone="green" icon={false} title="Вы ответили верно">
        {body}
      </Banner>
    ) : (
      <Banner tone="red" icon={false} title={`Неверно. Правильный ответ: ${right.join(", ")}`}>
        {body}
      </Banner>
    );
  }
  if (!poll.closed) return null;
  const best = Math.max(0, ...poll.options.map((o) => o.votes ?? 0));
  if (best === 0) return <Banner tone="gray" title="Опрос завершён, никто не ответил" />;
  const leaders = names.filter((_, i) => poll.options[i]!.votes === best);
  const share = `${votes(best)} из ${poll.voters}, ${Math.round((best / poll.voters) * 100)}%`;
  return (
    <Banner tone="green" title={leaders.length > 1 ? `Поровну: ${leaders.join(" и ")}` : `Победил вариант «${leaders[0]}»`}>
      {leaders.length > 1 ? `У каждого ${share}` : share}
    </Banner>
  );
}

/** Кто что выбрал, как голосовали сотрудники с каждым тегом и как шла явка по дням. */
function Votes({ poll, names }: { poll: Data; names: string[] }) {
  const [view, setView] = useState<View>("answers");
  const voters = poll.options.flatMap((o) => o.voters ?? []);
  // Группы по тегам Пачки: сотрудник с двумя тегами считается в обеих, без тегов в своей, последней. Большие группы первыми
  const NONE = "Без тегов";
  const tagsOf = (p: { tags: string[] }) => (p.tags.length > 0 ? p.tags : [NONE]);
  const groups = [...new Set(voters.flatMap(tagsOf))]
    .map((tag) => {
      const rows = poll.options
        .map((o, i) => ({ label: names[i]!, value: (o.voters ?? []).filter((p) => tagsOf(p).includes(tag)).length }))
        .filter((row) => row.value > 0)
        .sort((x, y) => y.value - x.value);
      return { tag, rows, sum: rows.reduce((count, row) => count + row.value, 0) };
    })
    .sort((a, b) => Number(a.tag === NONE) - Number(b.tag === NONE) || b.sum - a.sum || a.tag.localeCompare(b.tag, "ru"));
  const items = [
    ...(poll.anonymous ? [] : [{ value: "answers" as const, label: "Варианты" }]),
    ...(groups.length > 1 ? [{ value: "tags" as const, label: "Теги" }] : []),
    ...(poll.turnout.length > 1 ? [{ value: "days" as const, label: "Дни" }] : []),
  ];
  if (items.length === 0) return null;
  const shown = items.some((item) => item.value === view) ? view : items[0]!.value;
  return (
    <Card title="Голоса" actions={items.length > 1 && <Segments label="Как показать голоса" hideLabel value={shown} onChange={setView} options={items} />}>
      {shown === "answers" && (
        <Grid min={200} gap={24}>
          {poll.options.map((o, i) => (
            <Stack key={o.id} gap={12}>
              <Stack gap={4}>
                <Text strong lines={2}>
                  {names[i]}
                </Text>
                <Text tone="muted" size="sm">
                  {o.votes ? `${votes(o.votes)} · ${Math.round((o.votes / Math.max(poll.voters, 1)) * 100)}%` : "Никто не выбрал"}
                </Text>
              </Stack>
              {o.voters?.map((p) => (
                <Person key={p.id} name={p.name} src={p.src} />
              ))}
            </Stack>
          ))}
        </Grid>
      )}
      {shown === "tags" && (
        <Grid min={220} gap={24}>
          {groups.map(({ tag, rows, sum }) => (
            <Stack key={tag} gap={12}>
              <Stack gap={4}>
                <Text strong lines={1}>
                  {tag}
                </Text>
                <Text tone="muted" size="sm">
                  {votes(sum)}
                </Text>
              </Stack>
              <BarList ariaLabel={tag === NONE ? "Как голосовали сотрудники без тегов" : `Как голосовали с тегом «${tag}»`} items={rows} total={sum} />
            </Stack>
          ))}
        </Grid>
      )}
      {shown === "days" && (
        <LineChart
          ariaLabel="Сколько человек ответило к концу дня"
          data={poll.turnout}
          category={(row) => `${row.day.slice(8)}.${row.day.slice(5, 7)}`}
          series={[{ label: "Ответили", value: (row) => row.voters }]}
          area
          curve="step"
          height={180}
        />
      )}
    </Card>
  );
}

export function PollScreen() {
  const id = Number(useParams({ from: "/polls/$id" }).id) as Id<"polls">;
  const { created } = useSearch({ from: "/polls/$id" });
  const pollResult = useQuery(api.polls.get, { id });
  const vote = useMutation(api.polls.vote);
  const addOption = useMutation(api.polls.addOption);
  const remind = useMutation(api.remind.remind);
  const close = useMutation(api.manage.close);
  const remove = useMutation(api.manage.remove);
  const navigate = useNavigate();
  const now = useNow();
  const [sharing, setSharing] = useState(false);
  const [timing, setTiming] = useState(false);

  if (pollResult && pollResult.isErr()) return <ErrorScreen error={pollResult.error} />;
  const poll = pollResult?.value;
  if (poll === undefined) {
    return (
      <Page title="Опрос" back={<Link to="/" />}>
        <Loading />
      </Page>
    );
  }

  const names = poll.options.map((o, i) => o.label || `Вариант ${i + 1}`);
  const voted = poll.mine.length > 0;
  const chip = term(poll, now);
  // Себе автор не напоминает, поэтому в кнопке его нет
  const toRemind = poll.waitingCount - (poll.canVote && !voted ? 1 : 0);
  const canRemind = poll.canManage && !poll.closed && toRemind > 0;
  const reminded = poll.reminders >= 2 || (poll.remindedAt !== undefined && now - poll.remindedAt < 20 * 3_600_000);
  // Строка под вариантами: кто увидит ответ, когда откроются итоги и можно ли передумать. Участник читает её до голоса и сразу после
  const later = poll.anonymous || poll.afterClose ? "Итоги откроются, когда опрос завершится." : undefined;
  const note = poll.closed
    ? undefined
    : !poll.canVote
      ? poll.showResults
        ? undefined
        : later
      : voted
        ? ["Вы ответили.", poll.revote ? "Голос можно изменить, пока опрос идёт." : "Голос в этом опросе изменить нельзя.", !poll.showResults && later].filter(Boolean).join(" ")
        : [poll.anonymous ? "Опрос анонимный: кто что выбрал, не увидит никто, и автор тоже." : "Ваш ответ увидят участники опроса.", later ?? "Итоги откроются после вашего голоса."].join(" ");

  const manage = async (action: "close" | "remove") => {
    const question =
      action === "close"
        ? { title: "Завершить опрос?", text: "Голосовать больше не получится, итоги увидят все участники.", confirm: "Завершить" }
        : { title: "Удалить опрос?", text: "Вопрос, варианты и голоса пропадут без возможности вернуть.", confirm: "Удалить", danger: true };
    if (!(await confirm(question))) return;
    if (action === "close") return close({ id });
    await navigate({ to: "/" });
    return remove({ id });
  };
  const closeShare = () => {
    setSharing(false);
    if (created) void navigate({ to: "/polls/$id", params: { id: String(id) }, replace: true });
  };

  const extra = [
    ...(poll.canManage && !poll.closed ? [{ label: "Изменить срок", icon: "clock" as const, onSelect: () => setTiming(true) }] : []),
    // Викторину заново не открыть: после завершения правильный ответ видели все
    ...(poll.canManage && poll.closed && !poll.quiz ? [{ label: "Открыть заново", icon: "history" as const, onSelect: () => setTiming(true) }] : []),
    ...(poll.canManage ? [{ label: "Создать такой же", icon: "copy" as const, onSelect: () => navigate({ to: "/new", search: { from: Number(id) } }) }] : []),
    ...(poll.canManage && !poll.closed ? [{ label: "Завершить сейчас", icon: "circle-check-big" as const, onSelect: () => manage("close") }] : []),
    ...(poll.canManage ? [{ label: "Удалить", icon: "trash" as const, danger: true, onSelect: () => manage("remove") }] : []),
  ];

  const turnout = (
    <Card title="Явка">
      <Stat
        label="Ответили"
        value={`${poll.voters} из ${poll.audience}`}
        hint={poll.waitingCount === 0 ? "Все участники" : poll.closed ? `Не ответили: ${poll.waitingCount}` : `Ждём ещё ${waitFor(poll.waitingCount)}`}
        progress={{ value: poll.voters, max: Math.max(poll.audience, 1), segments: true }}
      />
      {!poll.closed && poll.waiting && poll.waiting.length > 0 && (
        <Stack gap={8}>
          {poll.waiting.slice(0, 5).map((p) => (
            <Person key={p.id} name={p.name} src={p.src} />
          ))}
          {poll.waiting.length > 5 && (
            <Text tone="muted" size="sm">
              и ещё {poll.waiting.length - 5}
            </Text>
          )}
        </Stack>
      )}
      <Stack gap={8}>
        {canRemind && (
          <Button
            icon="bell"
            wide
            disabled={reminded}
            onClick={async () => {
              const countResult = await remind({ id });
              if (countResult.isErr()) return countResult;
              const count = countResult.value;
              toast(count ? `Напоминание отправлено: ${count}` : "Все уже ответили", { tone: "success" });
            }}
          >
            {reminded ? "Уже напомнили" : `Напомнить ${remindTo(toRemind)}`}
          </Button>
        )}
        <Button icon="send" wide onClick={() => setSharing(true)}>
          Отправить в чат
        </Button>
        {canRemind && (
          <Text tone="muted" size="sm">
            {poll.remindedAt ? `Напоминали ${moment(poll.remindedAt)}` : `Напоминание бот пришлёт в личные сообщения тем, кто не ответил${poll.canVote && !voted ? ", кроме вас" : ""}`}
          </Text>
        )}
      </Stack>
    </Card>
  );

  const rules = (
    <Card title="Условия">
      <Facts
        items={[
          { label: "Срок", icon: "clock", value: poll.closed ? deadline(poll, now) : poll.closesAt ? `До ${moment(poll.closesAt)}` : "Без срока" },
          { label: "Участники", icon: "users", value: poll.everyone ? "Вся команда" : poll.chat ? `Чат «${poll.chat.name}»: ${poll.audience}` : `Выбранные: ${poll.audience}` },
          { label: "Голос", icon: "refresh-cw", value: poll.revote ? "Можно изменить" : "Изменить нельзя" },
          { label: "Имена", icon: poll.anonymous ? "eye-off" : "eye", value: poll.anonymous ? "Скрыты от всех" : "Видны участникам" },
          { label: "Итоги", icon: "chart-column", value: poll.afterClose ? "После завершения" : "Сразу после ответа" },
          ...(poll.remindsAt && !poll.closed
            ? [{ label: "Напоминание", icon: "bell" as const, value: poll.remindsAt > now ? `Бот напомнит ${moment(poll.remindsAt)}` : `Бот напомнил ${moment(poll.remindsAt)}` }]
            : []),
        ]}
      />
    </Card>
  );

  return (
    <Page title={poll.quiz ? "Викторина" : "Опрос"} back={<Link to="/" />}>
      <Split
        aside={
          <>
            {turnout}
            {rules}
          </>
        }
      >
        <Card>
          {/* Автор и меню опроса одной строкой, как у записи в ленте: «⋯» в шапке встало бы вплотную к кнопке Пачки в углу */}
          <Row justify="between" align="start" wrap={false}>
            <Person name={poll.author.name} src={poll.author.src} description={moment(poll.created)} />
            {extra.length > 0 && <Menu label="Что ещё сделать с опросом" items={extra} />}
          </Row>
          <Stack gap={8}>
            <Heading level={1}>{poll.question}</Heading>
            {poll.description && <Markdown text={poll.description} />}
            <Row gap={4}>
              {chip && (
                <Badge tone={chip.tone} icon={chip.icon}>
                  {chip.text}
                </Badge>
              )}
              {poll.anonymous && (
                <Badge tone="purple" icon="eye-off">
                  Анонимно
                </Badge>
              )}
              {poll.multiple && <Badge icon="list-checks">Несколько ответов</Badge>}
              {!poll.revote && !poll.closed && <Badge icon="lock">Голос не изменить</Badge>}
            </Row>
          </Stack>
          {!poll.canVote && !poll.closed && <Banner tone="gray">Вы не в числе участников и видите опрос как его автор или администратор.</Banner>}
          <Verdict poll={poll} names={names} />
          <Poll
            key={String(poll.id)}
            ariaLabel={poll.question}
            total={poll.voters}
            results={poll.showResults}
            leaders={poll.closed && !poll.quiz}
            confirm={!poll.revote}
            disabled={poll.closed || !poll.canVote || (voted && !poll.revote)}
            onAdd={poll.addOptions && poll.canVote ? (label) => addOption({ id, label }) : undefined}
            maxLength={LIMITS.option}
            options={poll.options.map((o) => ({
              value: o.id,
              label: o.label,
              image: o.image,
              note: o.addedBy ? `Автор варианта: ${o.addedBy}` : undefined,
              votes: o.votes,
              voters: o.voters,
              correct: o.correct,
            }))}
            {...(poll.multiple
              ? { multiple: true as const, value: poll.mine, onChange: (value: Id<"options">[]) => vote({ id, value }) }
              : { value: poll.mine[0], onChange: (value: Id<"options">) => vote({ id, value }) })}
          />
          {note && (
            <Text tone="muted" size="sm">
              {note}
            </Text>
          )}
        </Card>
        {poll.showResults && poll.voters > 0 && <Votes poll={poll} names={names} />}
      </Split>
      {timing && (
        <Deadline
          id={id}
          closed={poll.closed}
          closesAt={poll.closesAt}
          reminds={poll.remindsAt !== undefined}
          hides={poll.anonymous || poll.afterClose}
          onClose={() => setTiming(false)}
        />
      )}
      {(sharing || created) && <Share id={id} link={poll.link} closed={poll.closed} chat={poll.chat?.id} created={!!created && !sharing} onClose={closeShare} />}
    </Page>
  );
}
