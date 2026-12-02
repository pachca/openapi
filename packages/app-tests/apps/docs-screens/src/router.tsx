import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import { BoardScreen } from "./screens/Board";
import { CardScreen } from "./screens/Card";
import { ListScreen } from "./screens/List";
import { NumbersScreen } from "./screens/Numbers";
import { SettingsScreen } from "./screens/Settings";
import { TableScreen } from "./screens/Table";
import { useMe } from "./useMe";

function Layout() {
  const me = useMe();
  return (
    <Page
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/items" />}>Список</NavTab>
          <NavTab render={<Link to="/board" />}>Доска</NavTab>
          <NavTab render={<Link to="/table" />}>Таблица</NavTab>
          <NavTab render={<Link to="/numbers" />}>Сводка</NavTab>
          {me?.isAdmin && <NavTab render={<Link to="/settings" />}>Настройки</NavTab>}
        </NavTabs>
      }
    >
      <Outlet />
    </Page>
  );
}

const root = createRootRoute({ component: Layout });

const home = createRoute({ getParentRoute: () => root, path: "/", beforeLoad: () => { throw redirect({ to: "/items" }); } });
const list = createRoute({ getParentRoute: () => root, path: "/items", component: ListScreen });
const board = createRoute({ getParentRoute: () => root, path: "/board", component: BoardScreen });
const table = createRoute({ getParentRoute: () => root, path: "/table", component: TableScreen });
const numbers = createRoute({ getParentRoute: () => root, path: "/numbers", component: NumbersScreen });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });
const card = createRoute({ getParentRoute: () => root, path: "/items/$id", component: CardScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, list, board, table, numbers, settings, card]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" action={<Button render={<Link to="/items" />}>К списку</Button>} />,
});

declare module "@tanstack/react-router" { interface Register { router: typeof router } }
