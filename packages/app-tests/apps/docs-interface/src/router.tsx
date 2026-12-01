import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { ConnectionBar } from "./ConnectionBar";
import { errorText } from "./errors";
import { AskScreen } from "./screens/Ask";
import { ListScreen } from "./screens/List";
import { NewScreen } from "./screens/New";
import { RequestScreen } from "./screens/Request";
import { SearchScreen } from "./screens/Search";
import { SplitScreen } from "./screens/Split";

const root = createRootRoute({
  component: () => (
    <main>
      <ConnectionBar />
      <nav>
        <Link to="/">Заявки</Link> <Link to="/new">Новая</Link>
      </nav>
      <Outlet />
    </main>
  ),
  errorComponent: ({ error, reset }) => (
    <p>
      {errorText(error)} <button onClick={reset}>Повторить</button>
    </p>
  ),
  notFoundComponent: () => (
    <p>
      Такого экрана нет. <Link to="/">К заявкам</Link>
    </p>
  ),
});

const list = createRoute({
  getParentRoute: () => root,
  path: "/",
  validateSearch: (search): { status?: "done" } => (search.status === "done" ? { status: "done" } : {}),
  component: ListScreen,
});
const request = createRoute({ getParentRoute: () => root, path: "/requests/$id", component: RequestScreen });
const add = createRoute({ getParentRoute: () => root, path: "/new", component: NewScreen });
const search = createRoute({ getParentRoute: () => root, path: "/search", component: SearchScreen });
const ask = createRoute({ getParentRoute: () => root, path: "/ask", component: AskScreen });
const split = createRoute({ getParentRoute: () => root, path: "/split", component: SplitScreen });

export const router = createRouter({ routeTree: root.addChildren([list, request, add, search, ask, split]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
