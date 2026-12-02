import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { App } from "./App";
import { ErrorScreenExample } from "./examples/feedback";

const root = createRootRoute({ component: App });

// Экран один, разделы нужны ссылкам из примеров. Пример выбирают после решётки, она переходит вместе с адресом
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: ({ location }) => {
    throw redirect({ to: "/requests", hash: location.hash });
  },
});
const requests = createRoute({ getParentRoute: () => root, path: "/requests" });
const archive = createRoute({ getParentRoute: () => root, path: "/archive" });
const settings = createRoute({ getParentRoute: () => root, path: "/settings" });

export const router = createRouter({
  routeTree: root.addChildren([home, requests, archive, settings]),
  defaultErrorComponent: ErrorScreenExample,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
