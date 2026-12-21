import { createRootRoute, createRoute, createRouter, Link, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { DealSheet } from "./DealSheet";
import { DealsScreen } from "./screens/Deals";

/** Сделка открыта панелью поверх доски: у неё свой адрес, по нему ведут ссылки из напоминаний бота. */
function Opened() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigate();
  return <DealSheet id={Number(id) as Id<"deals">} onClose={() => navigate({ to: "/deals" })} />;
}

const root = createRootRoute();

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/deals" });
  },
});
const deals = createRoute({ getParentRoute: () => root, path: "/deals", component: DealsScreen });
const deal = createRoute({ getParentRoute: () => deals, path: "$id", component: Opened });

export const router = createRouter({
  routeTree: root.addChildren([home, deals.addChildren([deal])]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/deals" />}>К сделкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
