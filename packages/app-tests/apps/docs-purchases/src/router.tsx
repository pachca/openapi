import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { BoardScreen } from "./screens/Board";

// Доска одна. У открытой заявки свой адрес: на него ведёт кнопка в сообщении бота
const root = createRootRoute({ component: BoardScreen });
const board = createRoute({ getParentRoute: () => root, path: "/" });
const request = createRoute({ getParentRoute: () => root, path: "/requests/$id" });

export const router = createRouter({
  routeTree: root.addChildren([board, request]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
