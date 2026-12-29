import { useState } from "react";
import { Link, Outlet, useNavigate, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Badge, Board, BoardCard, Button, EmojiIcon, Empty, Icon, Person, plural, Row, SearchInput, Segments, Select, Table, Text, Toolbar, toast } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { STATUSES, facts } from "../../shared/requests";
import { TONES, day, namesLine } from "../looks";
import { useNewRequest } from "../NewRequest";
import { RejectDialog } from "../RequestSheet";

export type Whose = "mine" | "approve" | "all";

/**
 * Все заявки одним экраном. Слева в строке фильтров чьи заявки (свои, на моём согласовании, все у тех, кто ведёт заявки) и статус,
 * справа вид: таблица или доска по статусам. Что ждёт моего решения, стоит сверху, и решить его можно прямо из строки таблицы.
 */
export function RequestsScreen() {
  const meResult = useQuery(api.people.me);
  const me = meResult?.isOk() ? meResult.value : undefined;
  const { whose = "mine" } = useSearch({ from: "/requests" });
  const requestsResult = useQuery(api.requests.list, { whose: whose === "all" && me?.manager === false ? "mine" : whose });
  const requests = requestsResult?.isOk() ? requestsResult.value : undefined;
  const typesResult = useQuery(api.types.list, {});
  const decide = useMutation(api.approvals.decide);
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"table" | "board">("table");
  const [search, setSearch] = useState("");
  const [rejecting, setRejecting] = useState<Id<"requests">>();
  const navigate = useNavigate();
  const start = useNewRequest();
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (requestsResult && requestsResult.isErr()) return <ErrorScreen error={requestsResult.error} />;
  if (typesResult && typesResult.isErr()) return <ErrorScreen error={typesResult.error} />;
  const types = typesResult?.value;
  const open = (id: Id<"requests">) => navigate({ to: "/requests/$id", params: { id: String(id) }, search: { whose } });

  const text = search.trim().toLowerCase();
  const found = requests?.filter((r) => (!status || r.status === status) && `${r.title} ${r.authorName}`.toLowerCase().includes(text));
  const whoseOptions = [
    { value: "mine", label: "Мои заявки" },
    { value: "approve", label: "На моём согласовании" },
    ...(me?.manager ? [{ value: "all", label: "Все заявки" }] : []),
  ];
  const filtered = Boolean(text || status);
  const empty = filtered ? (
    <Empty icon="search" title="Ничего не нашлось" description="Проверьте поиск или выберите все статусы" />
  ) : whose === "approve" ? (
    <Empty icon="check-check" title="Решать пока нечего" description="Здесь появятся заявки, которые ждут вашего решения" />
  ) : (
    <Empty
      icon="clipboard-list"
      title="Заявок пока нет"
      description={types?.length ? "Выберите, что согласовать. Кому отправить заявку, приложение знает само" : "Напишите, что согласовать, и выберите, кто решает"}
      actions={
        // Первый запуск: типов ещё нет, настраивают их те, кто ведёт заявки
        me?.manager && !types?.length ? <Button render={<Link to="/settings" />}>Настроить типы</Button> : <Button onClick={() => start()}>Подать заявку</Button>
      }
    />
  );

  return (
    <>
      <SearchInput head value={search} onChange={setSearch} ariaLabel="Поиск заявок" />
      <Toolbar
        count={found && plural(found.length, "заявка", "заявки", "заявок")}
        actions={
          <Segments
            iconOnly
            hideLabel
            label="Вид"
            value={view}
            onChange={setView}
            options={[
              { value: "table", label: "Таблица", start: <Icon name="table" /> },
              { value: "board", label: "Доска", start: <Icon name="square-kanban" /> },
            ]}
          />
        }
      >
        <Select label="Чьи заявки" value={whose} onChange={(next) => navigate({ to: "/requests", search: { whose: next as Whose } })} options={whoseOptions} />
        {/* На доске статус и так колонка: отбор по нему нужен только таблице */}
        {view === "table" && <Select label="Статус" allLabel="Все статусы" value={status} onChange={setStatus} options={STATUSES} />}
      </Toolbar>
      {view === "board" ? (
        <Board
          ariaLabel="Заявки по статусам"
          items={requests?.filter((r) => `${r.title} ${r.authorName}`.toLowerCase().includes(text))}
          itemKey={(r) => r.id}
          columns={Object.entries(STATUSES).map(([id, title]) => ({ id, title, tone: TONES[id] }))}
          columnOf={(r) => r.status}
          onOpen={(r) => open(r.id)}
          card={(r) => (
            <BoardCard
              badge={r.toDecide && <Badge tone="blue">Ждёт вашего решения</Badge>}
              title={`${r.emoji} ${r.title}`}
              description={facts(r) || undefined}
              meta={r.status === "pending" ? `Ждёт: ${namesLine(r.waits)}` : day(r.closedAt ?? r.created)}
              end={<Avatar name={r.authorName} src={r.authorPhoto} size={20} />}
            />
          )}
          empty={empty}
        />
      ) : (
        <Table
          ariaLabel="Заявки"
          rows={found}
          rowKey={(r) => r.id}
          onOpen={(r) => open(r.id)}
          // Решить заявку можно прямо из строки, не открывая её
          rowActions={(r) =>
            r.toDecide
              ? [
                  {
                    label: "Согласовать",
                    icon: "check",
                    onSelect: async () => {
                      const decideResult = await decide({ request: r.id, approve: true });
                      if (decideResult.isErr()) return decideResult;
                      toast("Заявка согласована", { tone: "success" });
                    },
                  },
                  { label: "Отклонить", icon: "x", danger: true, onSelect: () => setRejecting(r.id) },
                ]
              : []
          }
          empty={empty}
          columns={[
            {
              title: "Заявка",
              cell: (r) => (
                <Row gap={8} wrap={false}>
                  <EmojiIcon emoji={r.emoji} size={20} />
                  <Text lines={1}>{r.title}</Text>
                </Row>
              ),
            },
            {
              title: "Статус",
              cell: (r) => (r.toDecide ? <Badge tone="blue">Ждёт вашего решения</Badge> : <Badge tone={TONES[r.status]}>{STATUSES[r.status]}</Badge>),
            },
            { title: "Автор", hideWhenNarrow: true, cell: (r) => <Person name={r.authorName} src={r.authorPhoto} size={20} /> },
            {
              title: "У кого",
              hideWhenNarrow: true,
              cell: (r) => (r.status !== "pending" ? "" : r.undelivered ? <Text tone="red" size="sm">Бот не смог написать</Text> : namesLine(r.waits)),
            },
            { title: "Подана", hideWhenNarrow: true, align: "right", cell: (r) => day(r.created) },
          ]}
        />
      )}
      {rejecting && <RejectDialog request={rejecting} onClose={() => setRejecting(undefined)} />}
      <Outlet />
    </>
  );
}
