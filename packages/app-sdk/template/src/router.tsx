import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { NotesScreen } from "./screens/Notes";
import { NoteScreen } from "./screens/Note";

function Layout() {
  return (
    <Page
      tabs={
        <NavTabs items={[{ label: "Заметки", render: <Link to="/notes" /> }]} />
      }
    >
      <Outlet />
    </Page>
  );
}

const root = createRootRoute({ component: Layout });

// У раздела свой адрес, заметка лежит под ним. Экран заметки рисует в шапке свой заголовок со стрелкой «Назад» вместо вкладок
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
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/notes" />}>К заметкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
