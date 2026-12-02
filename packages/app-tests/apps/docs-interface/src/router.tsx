import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import { ConnectionBar } from "./ConnectionBar";
import { AskScreen } from "./screens/Ask";
import { ListScreen } from "./screens/List";
import { NewScreen } from "./screens/New";
import { RequestScreen } from "./screens/Request";
import { SearchScreen } from "./screens/Search";
import { SplitScreen } from "./screens/Split";

const root = createRootRoute({
  component: () => (
    <Page
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/requests" />}>Заявки</NavTab>
          <NavTab render={<Link to="/search" />}>Каталог</NavTab>
        </NavTabs>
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
const request = createRoute({ getParentRoute: () => root, path: "/requests/$id", component: RequestScreen });
const add = createRoute({ getParentRoute: () => root, path: "/requests/new", component: NewScreen });
const search = createRoute({ getParentRoute: () => root, path: "/search", component: SearchScreen });
const ask = createRoute({ getParentRoute: () => root, path: "/ask", component: AskScreen });
const split = createRoute({ getParentRoute: () => root, path: "/split", component: SplitScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, list, request, add, search, ask, split]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такого экрана нет" action={<Button render={<Link to="/requests" />}>К заявкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
