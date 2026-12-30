import { useEffect, useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, Page } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { NewRequest, NewRequestContext, type Draft } from "./NewRequest";
import { RequestSheet } from "./RequestSheet";
import { RequestsScreen, type Whose } from "./screens/Requests";
import { SettingsScreen } from "./screens/Settings";
import { TypeSettingsScreen } from "./screens/TypeSettings";

/** Шапка без вкладок: поиск экрана, «Настройки» у аудитории «Ведут заявки» и главная кнопка. Отбор заявок в строке фильтров. */
function Layout() {
  const meResult = useQuery(api.people.me);
  const refresh = useMutation(api.people.refresh);
  const [draft, setDraft] = useState<Draft>();
  useEffect(() => {
    void refresh({}).unwrapOr(null); // список сотрудников останется прежним
  }, [refresh]);

  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  return (
    <NewRequestContext value={(next = {}) => setDraft(next)}>
      <Page
        actions={
          <>
            {/* Кнопка только для удобства: право на настройки проверяет каждая функция по аудитории */}
            {me?.manager && (
              <Button icon="settings" render={<Link to="/settings" />}>
                Настройки
              </Button>
            )}
            <Button variant="primary" icon="plus" onClick={() => setDraft({})}>
              Новая заявка
            </Button>
          </>
        }
      >
        <Outlet />
      </Page>
      {draft && <NewRequest draft={draft} onClose={() => setDraft(undefined)} />}
    </NewRequestContext>
  );
}

/** Заявка открыта панелью поверх списка: у неё свой адрес, по нему ведут кнопки в сообщениях бота. */
function Opened() {
  const { id } = useParams({ strict: false });
  const { whose } = useSearch({ from: "/requests" });
  const navigate = useNavigate();
  return <RequestSheet id={Number(id) as Id<"requests">} onClose={() => navigate({ to: "/requests", search: { whose } })} />;
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/requests" });
  },
});
// Какие заявки показать, лежит в адресе: бот ведёт согласующего сразу в «На моём согласовании»
const WHOSE = ["mine", "approve", "all"] as const;
const requests = createRoute({
  getParentRoute: () => root,
  path: "/requests",
  validateSearch: (search: Record<string, unknown>): { whose?: Whose } => (WHOSE.includes(search.whose as Whose) ? { whose: search.whose as Whose } : {}),
  component: RequestsScreen,
});
const request = createRoute({ getParentRoute: () => requests, path: "$id", component: Opened });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });
const type = createRoute({ getParentRoute: () => root, path: "/settings/types/$id", component: TypeSettingsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, requests.addChildren([request]), settings, type]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/requests" />}>К заявкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
