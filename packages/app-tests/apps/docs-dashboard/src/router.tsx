import { createContext, use, useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { SummaryScreen } from "./screens/Summary";
import { UploadsScreen } from "./screens/Uploads";
import { UploadDialog } from "./UploadDialog";

/** Открыть окно импорта файла: кнопка в шапке и кнопки пустых экранов. */
const UploadContext = createContext<() => void>(() => {});
export const useUpload = () => use(UploadContext);

function Layout() {
  const [uploading, setUploading] = useState(false);
  return (
    <UploadContext value={() => setUploading(true)}>
      <Page
        tabs={
          <NavTabs
            items={[
              { label: "Сводка", render: <Link to="/summary" /> },
              { label: "Файлы", render: <Link to="/files" /> },
            ]}
          />
        }
        actions={
          <Button variant="primary" icon="file-input" onClick={() => setUploading(true)}>
            Импорт
          </Button>
        }
      >
        <Outlet />
      </Page>
      {uploading && <UploadDialog onClose={() => setUploading(false)} />}
    </UploadContext>
  );
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/summary" });
  },
});
// Какой файл смотреть, лежит в адресе: после загрузки окно открывает сводку нового файла, а «Файлы» ведут к своему
const summary = createRoute({
  getParentRoute: () => root,
  path: "/summary",
  validateSearch: (search: Record<string, unknown>): { file?: number } => (typeof search.file === "number" ? { file: search.file } : {}),
  component: SummaryScreen,
});
const files = createRoute({ getParentRoute: () => root, path: "/files", component: UploadsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, summary, files]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/summary" />}>К сводке</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
