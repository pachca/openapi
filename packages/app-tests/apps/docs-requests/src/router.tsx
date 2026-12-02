import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { InboxScreen } from "./screens/Inbox";
import { NewRequestScreen } from "./screens/NewRequest";
import { RequestsScreen } from "./screens/Requests";
import { SettingsScreen } from "./screens/Settings";

function Layout() {
  const me = useQuery(api.approvers.me);
  const inbox = useQuery(api.requests.inbox, me?.isApprover ? {} : "skip");
  return (
    <Page
      width="narrow"
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/requests" />}>Мои заявки</NavTab>
          {me?.isApprover && (
            <NavTab render={<Link to="/inbox" />} count={inbox?.length || undefined}>
              На согласование
            </NavTab>
          )}
          {me?.isAdmin && <NavTab render={<Link to="/settings" />}>Настройки</NavTab>}
        </NavTabs>
      }
      actions={
        <Button variant="primary" icon="plus" render={<Link to="/requests/new" />}>
          Заявка
        </Button>
      }
    >
      <Outlet />
    </Page>
  );
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/requests" });
  },
});
const requests = createRoute({ getParentRoute: () => root, path: "/requests", component: RequestsScreen });
const create = createRoute({ getParentRoute: () => root, path: "/requests/new", component: NewRequestScreen });
const inbox = createRoute({ getParentRoute: () => root, path: "/inbox", component: InboxScreen });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, requests, create, inbox, settings]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" action={<Button render={<Link to="/requests" />}>К заявкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
