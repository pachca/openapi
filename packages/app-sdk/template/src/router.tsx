import { useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { NoteForm } from "./NoteForm";
import { NotesScreen } from "./screens/Notes";

function Layout() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Page
        tabs={<NavTabs items={[{ label: "Заметки", render: <Link to="/notes" /> }]} />}
        actions={
          <Button variant="primary" narrowIcon="plus" onClick={() => setAdding(true)}>
            Заметка
          </Button>
        }
      >
        <Outlet />
      </Page>
      {adding && <NoteForm onClose={() => setAdding(false)} />}
    </>
  );
}

const root = createRootRoute({ component: Layout });

// У раздела свой адрес, «/» ведёт на первый
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/notes" });
  },
});
const notes = createRoute({ getParentRoute: () => root, path: "/notes", component: NotesScreen });

// Ошибка и неизвестный адрес встают на место экрана, вкладки остаются
export const router = createRouter({
  routeTree: root.addChildren([home, notes]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/notes" />}>К заметкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
