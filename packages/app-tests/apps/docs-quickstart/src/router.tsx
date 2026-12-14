import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, Page } from "@pachca/app-react/ui";
import { TasksScreen } from "./screens/Tasks";

const root = createRootRoute({
  component: () => (
    <Page width="narrow">
      <Outlet />
    </Page>
  ),
});

const tasks = createRoute({ getParentRoute: () => root, path: "/", component: TasksScreen });

export const router = createRouter({
  routeTree: root.addChildren([tasks]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/" />}>На главную</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
