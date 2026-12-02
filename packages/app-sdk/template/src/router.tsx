import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import { NotesScreen } from "./screens/Notes";
import { NoteScreen } from "./screens/Note";

function Layout() {
  return (
    <Page
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/notes" />}>Заметки</NavTab>
        </NavTabs>
      }
    >
      <Outlet />
    </Page>
  );
}

const root = createRootRoute({ component: Layout });

// У раздела свой адрес, заметка лежит под ним: так вкладка остаётся выбранной и на экране заметки
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/notes" });
  },
});
const notes = createRoute({ getParentRoute: () => root, path: "/notes", component: NotesScreen });
const note = createRoute({ getParentRoute: () => root, path: "/notes/$id", component: NoteScreen });

// Ошибка и неизвестный адрес встают на место экрана, вкладки остаются
export const router = createRouter({
  routeTree: root.addChildren([home, notes, note]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" action={<Button render={<Link to="/notes" />}>К заметкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
