import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { TasksScreen } from "./screens/Tasks";

const root = createRootRoute({
  component: () => (
    <main>
      <Outlet />
    </main>
  ),
  errorComponent: ({ error, reset }) => (
    <p className="err">
      {error instanceof Error ? error.message : String(error)} <button onClick={reset}>Повторить</button>
    </p>
  ),
  notFoundComponent: () => <p>Такой страницы нет. <Link to="/">На главную</Link></p>,
});

const tasks = createRoute({ getParentRoute: () => root, path: "/", component: TasksScreen });

export const router = createRouter({ routeTree: root.addChildren([tasks]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
