import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { CalendarScreen } from "./screens/Calendar";

const root = createRootRoute({ component: CalendarScreen });
const home = createRoute({ getParentRoute: () => root, path: "/" });
// Запись открыта панелью поверх календаря: по этому адресу ведут сообщения бота
const vacation = createRoute({ getParentRoute: () => root, path: "/vacations/$id" });

export const router = createRouter({
  routeTree: root.addChildren([home, vacation]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
