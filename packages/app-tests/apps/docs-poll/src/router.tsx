import { createRootRoute, createRouter } from "@tanstack/react-router";
import { ErrorScreen } from "@pachca/app-react/ui";
import { PollScreen } from "./screens/Poll";

const root = createRootRoute({ component: PollScreen });

export const router = createRouter({
  routeTree: root,
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
