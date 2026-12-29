import { useEffect } from "react";
import { useMutation } from "@pachca/app-react";
import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { NewPollScreen } from "./screens/NewPoll";
import { PollScreen } from "./screens/Poll";
import { PollsScreen } from "./screens/Polls";
import { useMe } from "./useMe";

function Root() {
  const meResult = useMe(); // при открытии сервер обновляет имя сотрудника
  const refresh = useMutation(api.team.refresh);
  useEffect(() => {
    void refresh({}).unwrapOr(null); // список команды останется прежним
  }, [refresh]);
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  return <Outlet />;
}

const root = createRootRoute({ component: Root });
const list = createRoute({ getParentRoute: () => root, path: "/", component: PollsScreen });
const create = createRoute({
  getParentRoute: () => root,
  path: "/new",
  component: NewPollScreen,
  // «Создать такой же»: конструктор открывается с вопросом, вариантами и настройками прежнего опроса
  validateSearch: (search: Record<string, unknown>): { from?: number } => (Number(search.from) > 0 ? { from: Number(search.from) } : {}),
});
const poll = createRoute({
  getParentRoute: () => root,
  path: "/polls/$id",
  component: PollScreen,
  // Сразу после создания экран опроса открывается с окном «Отправить в чат»
  validateSearch: (search: Record<string, unknown>): { created?: true } => (search.created ? { created: true } : {}),
});

export const router = createRouter({
  routeTree: root.addChildren([list, create, poll]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
