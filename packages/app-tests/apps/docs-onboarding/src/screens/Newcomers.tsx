import { Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Empty, Person, plural, Progress, Row, Table, Text, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { dayName } from "../../shared/plans";
import { useOpenForm } from "../forms";

/** Новички для HR и наставника: кто когда выходит и сколько прошёл. Строка открывает план панелью. */
export function NewcomersScreen() {
  const accessResult = useQuery(api.newcomers.access);
  const newcomersResult = useQuery(api.newcomers.list);
  const open = useOpenForm();

  if (accessResult && accessResult.isErr()) return <ErrorScreen error={accessResult.error} />;
  const access = accessResult?.value;
  if (newcomersResult && newcomersResult.isErr()) return <ErrorScreen error={newcomersResult.error} />;
  const newcomers = newcomersResult?.value;
  return (
    <>
      {newcomers?.length !== 0 && <Toolbar count={newcomers ? plural(newcomers.length, "новичок", "новичка", "новичков") : "Новички"} />}
      <Table
        ariaLabel="Новички"
        rows={newcomers}
        rowKey={(n) => n.id}
        rowLink={(n) => <Link to="/newcomers/$id" params={{ id: String(n.id) }} />}
        empty={
          access?.hr ? (
            <Empty icon="user-plus" title="Новичков пока нет" description="Добавьте сотрудника, который скоро выходит: план соберётся из шаблона" actions={<Button onClick={() => open("newcomer")}>Добавить новичка</Button>} />
          ) : (
            <Empty icon="users" title="Новичков пока нет" description="Здесь появятся новички, которых вы ведёте как наставник" />
          )
        }
        columns={[
          // В строке таблицы сотрудник одной строкой с маленьким аватаром, день выхода своим столбцом
          { title: "Новичок", cell: (n) => <Person name={n.name} src={n.photo} size={20} /> },
          { title: "Выход", cell: (n) => dayName(n.startsOn) },
          { title: "Наставник", cell: (n) => <Person name={n.mentorName} src={n.mentorPhoto} size={20} /> },
          {
            title: "Пройдено",
            width: 160,
            // Число сбоку от полосы, а не над ней: строка таблицы остаётся в одну линию
            cell: (n) => (
              <Row gap={8} wrap={false}>
                <Progress ariaLabel={`Пройдено шагов: ${n.name}`} value={n.done} max={n.total} />
                <Text size="sm">
                  {n.done}/{n.total}
                </Text>
              </Row>
            ),
          },
        ]}
      />
      <Outlet />
    </>
  );
}
