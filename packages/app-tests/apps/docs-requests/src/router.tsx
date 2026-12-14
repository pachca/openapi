import { useEffect, useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { NewRequest, NewRequestContext, type Draft } from "./NewRequest";
import { RequestSheet } from "./RequestSheet";
import { AllScreen } from "./screens/All";
import { InboxScreen } from "./screens/Inbox";
import { RequestsScreen } from "./screens/Requests";
import { SettingsScreen } from "./screens/Settings";
import { TypeSettingsScreen } from "./screens/TypeSettings";

function Layout() {
  const me = useQuery(api.people.me);
  const inbox = useQuery(api.approvals.inbox);
  const refresh = useMutation(api.people.refresh);
  const [draft, setDraft] = useState<Draft>();
  useEffect(() => {
    refresh({}).catch(() => {}); // список сотрудников останется прежним
  }, [refresh]);

  return (
    <NewRequestContext value={(next = {}) => setDraft(next)}>
      <Page
        tabs={
          <NavTabs>
            <NavTab render={<Link to="/requests" />}>Мои заявки</NavTab>
            <NavTab render={<Link to="/inbox" />} count={inbox?.length || undefined}>
              На согласование
            </NavTab>
            {/* Вкладки зависят от роли только для удобства: право проверяет каждая функция */}
            {me?.isAdmin && <NavTab render={<Link to="/all" />}>Все заявки</NavTab>}
            {me?.isAdmin && <NavTab render={<Link to="/settings" />}>Настройки</NavTab>}
          </NavTabs>
        }
        actions={
          <Button variant="primary" compactIcon="plus" onClick={() => setDraft({})}>
            Новая заявка
          </Button>
        }
      >
        <Outlet />
      </Page>
      {draft && <NewRequest draft={draft} onClose={() => setDraft(undefined)} />}
    </NewRequestContext>
  );
}

/** Заявка открыта панелью поверх своего списка: у неё свой адрес, по нему ведут кнопки в сообщениях бота. */
function Opened({ back }: { back: "/requests" | "/inbox" | "/all" }) {
  const { id } = useParams({ strict: false });
  const navigate = useNavigate();
  return <RequestSheet id={Number(id) as Id<"requests">} onClose={() => navigate({ to: back })} />;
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
const request = createRoute({ getParentRoute: () => requests, path: "$id", component: () => <Opened back="/requests" /> });
const inbox = createRoute({ getParentRoute: () => root, path: "/inbox", component: InboxScreen });
const asked = createRoute({ getParentRoute: () => inbox, path: "$id", component: () => <Opened back="/inbox" /> });
const all = createRoute({ getParentRoute: () => root, path: "/all", component: AllScreen });
const any = createRoute({ getParentRoute: () => all, path: "$id", component: () => <Opened back="/all" /> });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });
const type = createRoute({ getParentRoute: () => root, path: "/settings/types/$id", component: TypeSettingsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, requests.addChildren([request]), inbox.addChildren([asked]), all.addChildren([any]), settings, type]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" action={<Button render={<Link to="/requests" />}>К заявкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
