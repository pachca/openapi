import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { errorText } from "./errors";
import { NotesScreen } from "./screens/Notes";
import { NoteScreen } from "./screens/Note";

const root = createRootRoute({
  component: () => (
    <main>
      <nav className="bar">
        <Link className="chip" to="/">Заметки</Link>
        <a className="small" href="https://www.pachca.com/">pachca.com</a>
      </nav>
      <Outlet />
    </main>
  ),
  errorComponent: ({ error, reset }) => (
    <main>
      <p className="err">{errorText(error)}</p>
      <button className="btn" onClick={reset}>Повторить</button>
    </main>
  ),
  notFoundComponent: () => <p className="empty">Такой страницы нет. <Link to="/">К заметкам</Link></p>,
});

const notes = createRoute({ getParentRoute: () => root, path: "/", component: NotesScreen });
const note = createRoute({ getParentRoute: () => root, path: "/notes/$id", component: NoteScreen });

export const router = createRouter({ routeTree: root.addChildren([notes, note]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
