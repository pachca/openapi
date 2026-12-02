import { createRootRoute, createRouter } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { Ideas } from "./screens/Ideas";

const root = createRootRoute({ component: Ideas });

export const router = createRouter({
  routeTree: root,
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
