import { createRootRoute, createRouter } from "@tanstack/react-router";
import { Ideas } from "./screens/Ideas";
import { errorText } from "./errors";

const root = createRootRoute({
  component: Ideas,
  errorComponent: ({ error, reset }) => (
    <main>
      <p className="err">{errorText(error)}</p>
      <button className="btn" onClick={reset}>
        Повторить
      </button>
    </main>
  ),
});

export const router = createRouter({ routeTree: root });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
