import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { errorText } from "./errors";
import { TasksScreen } from "./screens/Tasks";

const root = createRootRoute({
  component: () => (
    <main>
      <Outlet />
    </main>
  ),
  errorComponent: ({ error, reset }) => (
    <main>
      <p className="err">{errorText(error)}</p>
      <button className="btn" onClick={reset}>Повторить</button>
    </main>
  ),
  notFoundComponent: () => <p className="empty">Такой страницы нет. <Link to="/">На главную</Link></p>,
});

const tasks = createRoute({ getParentRoute: () => root, path: "/", component: TasksScreen });

export const router = createRouter({ routeTree: root.addChildren([tasks]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
