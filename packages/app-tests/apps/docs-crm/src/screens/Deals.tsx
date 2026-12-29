import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { Outlet, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Avatar,
  Board,
  BoardCard,
  Button,
  Empty,
  Grid,
  Loading,
  Page,
  PeopleSelect,
  SearchInput,
  Stat,
  Switch,
  Text,
  Toolbar,
  plural,
  today,
  type BoardColumn,
} from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { FIRST_STAGE, OPEN_STAGES, STAGES, rubles } from "../../shared/deals";
import { LostDialog } from "../LostDialog";
import { NewDeal } from "../DealForm";
import { TONES, dueBadge } from "../looks";
import { useMe } from "../useMe";

const MONTHS = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];

export function DealsScreen() {
  const meResult = useMe();
  const boardResult = useQuery(api.deals.board);
  const board = boardResult?.isOk() ? boardResult.value : undefined;
  // Карточка переезжает сразу. Если сервер откажет, она вернётся на место сама
  const move = useMutation(api.deals.move).withOptimisticUpdate((store, { id, stage }) => {
    const all = store.getQuery(api.deals.board, {});
    if (all) store.setQuery(api.deals.board, {}, { ...all, deals: all.deals.map((d) => (d._id === id ? { ...d, stage } : d)) });
  });
  const navigate = useNavigate();
  const [owner, setOwner] = useState("");
  const [search, setSearch] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const me = meResult?.isOk() ? meResult.value : undefined;
  const [losing, setLosing] = useState<{ id: Id<"deals">; done: () => void }>();
  if (boardResult && boardResult.isErr()) return <ErrorScreen error={boardResult.error} />;
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;

  if (me === undefined) return <Page><Loading /></Page>;
  const day = today();
  const deals = board?.deals;
  const owners = [...new Map((deals ?? []).map((d) => [d.owner, { id: d.owner, name: d.ownerName, src: d.ownerPhoto }])).values()];
  const picked = owners.some((o) => o.id === owner) ? owner : ""; // последнюю сделку менеджера убрали: показываем всех
  const mine = deals?.filter((d) => !picked || d.owner === picked);
  const open = mine?.filter((d) => OPEN_STAGES.includes(d.stage)) ?? [];
  const todo = open.filter((d) => d.stepOn && d.stepOn <= day);
  const late = todo.filter((d) => d.stepOn! < day);
  const won = mine?.filter((d) => d.stage === "won" && d.wonOn?.startsWith(day.slice(0, 7))) ?? [];
  const sum = (list: { sum: number }[]) => list.reduce((total, d) => total + d.sum, 0);

  const text = search.trim().toLowerCase();
  const found = mine?.filter(
    (d) => (!dueOnly || todo.includes(d)) && [d.company, d.contact, d.email ?? ""].some((field) => field.toLowerCase().includes(text))
  );
  // В заголовке колонки сумма её сделок, у отказов суммы нет
  // Дела бывают только у сделок в работе: закрытые этапы тогда не нужны
  const columns: BoardColumn[] = Object.entries(STAGES)
    .filter(([id]) => !dueOnly || OPEN_STAGES.includes(id))
    .map(([id, title]) => {
      const total = sum(found?.filter((d) => d.stage === id) ?? []);
      return { id, title, description: id !== "lost" ? rubles(total) : undefined, tone: TONES[id] };
    });
  const lead = board?.lead ?? false;

  return (
    <Page
      search={<SearchInput value={search} onChange={setSearch} ariaLabel="Поиск по компании, контакту и почте" />}
      actions={
        <>
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Сделка
          </Button>
        </>
      }
    >
      {/* Пока сделок нет совсем, отбор и итоги не нужны: остаётся первый шаг */}
      {deals?.length !== 0 && (
        <>
          <Toolbar count={found && plural(found.length, "сделка", "сделки", "сделок")}>
            <PeopleSelect label="Ответственный" placeholder="Все менеджеры" allLabel="Все менеджеры" options={owners} value={picked} onChange={setOwner} />
            <Switch label="Только на сегодня" checked={dueOnly} onChange={setDueOnly} />
          </Toolbar>
          <Grid>
            <Stat label="В работе" value={mine && rubles(sum(open))} aside={mine && plural(open.length, "сделка", "сделки", "сделок")} />
            <Stat
              label="На сегодня и ранее"
              value={mine && todo.length}
              aside={late.length > 0 && `просрочено ${late.length}`}
              info="Сделки в работе, у которых следующий шаг на сегодня или уже прошёл. Нажмите, чтобы оставить на доске только их"
              onClick={() => setDueOnly(!dueOnly)}
            />
            <Stat label={`Выиграно в ${MONTHS[Number(day.slice(5, 7)) - 1]}`} value={mine && rubles(sum(won))} aside={mine && plural(won.length, "сделка", "сделки", "сделок")} />
          </Grid>
        </>
      )}
      <Board
        ariaLabel="Сделки"
        items={found}
        columns={columns}
        columnOf={(d) => d.stage}
        onAdd={() => setAdding(true)}
        canAdd={(stage) => stage === FIRST_STAGE}
        addLabel="Новая сделка"
        itemKey={(d) => d._id}
        canMove={(d) => lead || d.owner === me.id}
        // Отказ спрашивает причину: карточка стоит в «Отказе», пока окно открыто
        onMove={(d, stage) => (stage === "lost" ? new Promise<void>((done) => setLosing({ id: d._id, done })) : move({ id: d._id, stage }))}
        onOpen={(d) => navigate({ to: "/deals/$id", params: { id: String(d._id) } })}
        card={(d) => {
          const when = d.stepOn && OPEN_STAGES.includes(d.stage) ? dueBadge(d.stepOn, day) : undefined;
          return (
            <BoardCard
              title={d.company}
              description={d.contact}
              // Срок в строке с суммой, как у задач: «180 000 ₽ · до 18 дек.», просроченный красным. Серым блоком только сам шаг
              meta={
                <>
                  {rubles(d.sum)}
                  {when && (
                    <>
                      {" · "}
                      <Text as="span" size="sm" tone={when.tone === "red" ? "red" : "muted"}>
                        {when.tone === "yellow" ? "сегодня" : `до ${when.text}`}
                      </Text>
                    </>
                  )}
                </>
              }
              counters={d.comments > 0 ? [{ icon: "message-circle", value: d.comments, label: "Комментарии" }] : []}
              note={d.stage === "lost" ? d.reason : d.step}
              end={<Avatar name={d.ownerName} src={d.ownerPhoto} size={20} />}
            />
          );
        }}
        empty={
          deals?.length ? (
            <Empty icon="search" title="Ничего не нашлось" description="Проверьте название или выберите всех менеджеров" />
          ) : (
            <Empty
              icon="briefcase"
              title="Сделок пока нет"
              description={`Добавьте первую, и она появится в этапе «${STAGES[FIRST_STAGE]}»`}
              actions={<Button onClick={() => setAdding(true)}>Новая сделка</Button>}
            />
          )
        }
      />
      <Outlet />
      {adding && <NewDeal me={me.id} lead={lead} onClose={() => setAdding(false)} />}
      {losing && (
        <LostDialog
          id={losing.id}
          onClose={() => {
            losing.done();
            setLosing(undefined);
          }}
        />
      )}
    </Page>
  );
}
