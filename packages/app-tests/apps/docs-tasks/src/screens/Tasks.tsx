import { useState } from "react";
import { Outlet, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Badge, Board, BoardCard, Button, Empty, Icon, Loading, Row, SearchInput, Select, Switch, Text, Toolbar, plural, today } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { COLUMNS, dueText, FIRST_COLUMN, LAST_COLUMN, PROJECTS } from "../../shared/tasks";
import { columns, dueTone, projects } from "../looks";
import { useNewTask } from "../TaskForm";
import { useMe } from "../useMe";

export function TasksScreen() {
  const meResult = useMe();
  const add = useNewTask();
  const navigate = useNavigate();
  const [mine, setMine] = useState(false);
  const [project, setProject] = useState("");
  const [search, setSearch] = useState("");
  const tasksResult = useQuery(api.tasks.board);
  const tasks = tasksResult?.isOk() ? tasksResult.value : undefined;
  // Карточка переезжает сразу. Если сервер откажет, она вернётся на место сама
  const move = useMutation(api.tasks.move).withOptimisticUpdate((store, { id, status }) => {
    const all = store.getQuery(api.tasks.board, {});
    if (all) store.setQuery(api.tasks.board, {}, all.map((t) => (t._id === id ? { ...t, status } : t)));
  });

  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  if (tasksResult && tasksResult.isErr()) return <ErrorScreen error={tasksResult.error} />;
  if (me === undefined) return <Loading />;
  const now = today();
  const text = search.trim().toLowerCase();
  const found = tasks?.filter(
    (t) =>
      (!mine || t.assignee === me.id) &&
      (!project || t.project === project) &&
      (t.title.toLowerCase().includes(text) || `#${t.number}` === text || String(t.number) === text)
  );
  const filtered = mine || project || text;

  return (
    <>
      <SearchInput head value={search} onChange={setSearch} ariaLabel="Поиск задач" />
      <Toolbar
        count={found && plural(found.length, "задача", "задачи", "задач")}
      >
        <Select label="Проект" allLabel="Все проекты" value={project} onChange={setProject} options={projects} />
        <Switch label="Только мои" checked={mine} onChange={setMine} />
      </Toolbar>
      <Board
        ariaLabel="Задачи"
        items={found}
        columns={columns}
        columnOf={(t) => t.status}
        itemKey={(t) => t._id}
        // Переносят автор и исполнитель: остальным карточка открывается, но не двигается
        canMove={(t) => t.author === me.id || t.assignee === me.id}
        onMove={(t, status) => move({ id: t._id, status })}
        onAdd={(status) => add(status)}
        addLabel="Новая задача"
        onOpen={(t) => navigate({ to: "/tasks/$id", params: { id: String(t._id) } })}
        card={(t) => (
          <BoardCard
            badge={
              <>
                {t.urgent && <Badge tone="red">Срочный</Badge>}
                <Badge tone={PROJECTS[t.project]?.tone}>{PROJECTS[t.project]?.name ?? t.project}</Badge>
              </>
            }
            title={t.title}
            // Срок в строке с номером, а не плашкой: плашки над названием это проект и срочность, среди них срок путается
            meta={
              <>
                #{t.number}
                {t.dueOn && t.status !== LAST_COLUMN && (
                  <>
                    {" · "}
                    <Text as="span" size="sm" tone={dueTone(t.dueOn, now, t.status) === "red" ? "red" : "muted"}>
                      {dueText(t.dueOn, now)}
                    </Text>
                  </>
                )}
              </>
            }
            counters={[
              ...(t.checks > 0 ? [{ icon: "circle-check" as const, value: `${t.checked}/${t.checks}`, label: "Чек-лист" }] : []),
              ...(t.comments > 0 ? [{ icon: "message-circle" as const, value: t.comments, label: "Комментарии" }] : []),
            ]}
            end={t.assigneeName && <Avatar name={t.assigneeName} src={t.assigneePhoto} size={20} />}
          />
        )}
        empty={
          filtered ? (
            <Empty icon="search" title="Ничего не нашлось" description="Проверьте название или снимите отбор" />
          ) : (
            <Empty
              icon="square-kanban"
              title="Задач пока нет"
              description={`Создайте первую, и она появится в колонке «${COLUMNS[FIRST_COLUMN]}»`}
              actions={<Button onClick={() => add()}>Новая задача</Button>}
            />
          )
        }
      />
      <Outlet />
    </>
  );
}
