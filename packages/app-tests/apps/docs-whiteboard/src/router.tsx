import { useEffect } from "react";
import { useAction } from "@pachca/app-react";
import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { BoardScreen } from "./screens/Board";
import { BoardsScreen } from "./screens/Boards";

function Root() {
  // При открытии сервер берёт имя сотрудника из Пачки: оно стоит на его стикерах и досках
  const hello = useAction(api.people.hello);
  useEffect(() => {
    void hello({}).unwrapOr(null); // имя останется прежним, приложение работает и без него
  }, [hello]);
  return <Outlet />;
}

const root = createRootRoute({ component: Root });
const list = createRoute({ getParentRoute: () => root, path: "/", component: BoardsScreen });
const board = createRoute({ getParentRoute: () => root, path: "/boards/$id", component: BoardScreen });

export const router = createRouter({
  routeTree: root.addChildren([list, board]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
