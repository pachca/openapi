import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { ConnectionBar } from "./ConnectionBar";
import { RequestSheet } from "./RequestSheet";
import { AskScreen } from "./screens/Ask";
import { ListScreen } from "./screens/List";
import { NewScreen } from "./screens/New";
import { SearchScreen } from "./screens/Search";
import { SplitScreen } from "./screens/Split";

const root = createRootRoute({
  component: () => (
    <Page
      tabs={
        <NavTabs items={[{ label: "Заявки", render: <Link to="/requests" /> }, { label: "Каталог", render: <Link to="/search" /> }]} />
      }
      actions={
        <Button variant="primary" icon="plus" render={<Link to="/requests/new" />}>
          Заявка
        </Button>
      }
    >
      <ConnectionBar />
      <Outlet />
    </Page>
  ),
});

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/requests" });
  },
});
const list = createRoute({
  getParentRoute: () => root,
  path: "/requests",
  validateSearch: (search): { status?: "done" } => (search.status === "done" ? { status: "done" } : {}),
  component: ListScreen,
});
// Заявка внутри списка: панель открывается поверх него
const request = createRoute({ getParentRoute: () => list, path: "$id", component: RequestSheet });
const add = createRoute({ getParentRoute: () => root, path: "/requests/new", component: NewScreen });
const search = createRoute({ getParentRoute: () => root, path: "/search", component: SearchScreen });
const ask = createRoute({ getParentRoute: () => root, path: "/ask", component: AskScreen });
const split = createRoute({ getParentRoute: () => root, path: "/split", component: SplitScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, list.addChildren([request]), add, search, ask, split]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такого экрана нет" actions={<Button render={<Link to="/requests" />}>К заявкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
