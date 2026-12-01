import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { errorText } from "./errors";
import { InboxScreen } from "./screens/Inbox";
import { NewRequestScreen } from "./screens/NewRequest";
import { RequestsScreen } from "./screens/Requests";
import { SettingsScreen } from "./screens/Settings";
import { Icon, PLUS } from "./ui/Dialog";

function Layout() {
  const me = useQuery(api.approvers.me);
  const inbox = useQuery(api.requests.inbox, me?.isApprover ? {} : "skip");
  return (
    <main>
      <nav className="bar">
        <div>
          <Link className="chip" to="/">
            Мои заявки
          </Link>
          {me?.isApprover && (
            <Link className="chip" to="/inbox">
              На согласование {inbox?.length ? <span>{inbox.length}</span> : null}
            </Link>
          )}
          {me?.isAdmin && (
            <Link className="chip" to="/settings">
              Настройки
            </Link>
          )}
        </div>
        <Link className="btn primary" to="/new">
          <Icon path={PLUS} /> Заявка
        </Link>
      </nav>
      <Outlet />
    </main>
  );
}

const root = createRootRoute({
  component: Layout,
  errorComponent: ({ error, reset }) => (
    <main>
      <p className="err">{errorText(error)}</p>
      <button className="btn" onClick={reset}>
        Повторить
      </button>
    </main>
  ),
  notFoundComponent: () => (
    <p className="empty">
      Такой страницы нет. <Link to="/">К заявкам</Link>
    </p>
  ),
});

const requests = createRoute({ getParentRoute: () => root, path: "/", component: RequestsScreen });
const create = createRoute({ getParentRoute: () => root, path: "/new", component: NewRequestScreen });
const inbox = createRoute({ getParentRoute: () => root, path: "/inbox", component: InboxScreen });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });

export const router = createRouter({ routeTree: root.addChildren([requests, create, inbox, settings]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
