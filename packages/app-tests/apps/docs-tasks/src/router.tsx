import { useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, Page } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { TaskSheet } from "./TaskSheet";
import { NewTask, NewTaskContext } from "./TaskForm";
import { TasksScreen } from "./screens/Tasks";
import { exportTasks } from "./exportTasks";

function Layout() {
  const [adding, setAdding] = useState<{ status?: string }>(); // окно новой задачи и колонка, куда её добавляют

  return (
    <NewTaskContext value={(status) => setAdding({ status })}>
      <Page
        actions={
          <>
            {/* Файл для Excel, своей аналитики или примера «Дашборд» */}
            <Button icon="file-output" onClick={exportTasks}>
              Экспорт
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setAdding({})}>
              Задача
            </Button>
          </>
        }
      >
        <Outlet />
      </Page>
      {adding && <NewTask status={adding.status} onClose={() => setAdding(undefined)} />}
    </NewTaskContext>
  );
}

/** Задача открыта панелью поверх доски: у неё свой адрес, по нему ведёт сообщение бота исполнителю. */
function Opened() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigate();
  return <TaskSheet id={Number(id) as Id<"tasks">} onClose={() => navigate({ to: "/tasks" })} />;
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/tasks" });
  },
});
const tasks = createRoute({ getParentRoute: () => root, path: "/tasks", component: TasksScreen });
const task = createRoute({ getParentRoute: () => tasks, path: "$id", component: Opened });

export const router = createRouter({
  routeTree: root.addChildren([home, tasks.addChildren([task])]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/tasks" />}>К задачам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
