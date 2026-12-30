import { useEffect } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { BookingSheet } from "./BookingSheet";
import { BookScreen } from "./screens/Book";
import { MeetingsScreen } from "./screens/Meetings";
import { SettingsScreen } from "./screens/Settings";
import { useMe } from "./useMe";
import { BookingProvider, useBooking } from "./booking";

function Layout() {
  return (
    <BookingProvider>
      <Shell />
    </BookingProvider>
  );
}

/** Шапка: разделы, «Найти свободную» и главная «Забронировать» для обоих разделов, у администраторов офиса «Настройки». */
function Shell() {
  const meResult = useMe();
  const { places, office, book, find } = useBooking();
  const ready = Boolean(office?.rooms.length);
  const refresh = useMutation(api.team.refresh);
  useEffect(() => {
    void refresh({}).unwrapOr(null); // список участников останется прежним
  }, [refresh]);
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;

  return (
    <Page
      tabs={
        <NavTabs
          items={[
            { label: "Бронь", render: <Link to="/book" /> },
            { label: "Мои встречи", render: <Link to="/meetings" /> },
          ]}
        />
      }
      actions={
        <>
          {ready && (
            <>
              <Button icon="search" onClick={find}>
                Найти свободную
              </Button>
              <Button variant="primary" icon="plus" onClick={() => book()}>
                Забронировать
              </Button>
            </>
          )}
          {/* Кнопка зависит от аудитории только для удобства: право проверяет каждая функция */}
          {places?.canManage && (
            <Button icon="settings" render={<Link to="/settings" />}>
              Настройки
            </Button>
          )}
        </>
      }
    >
      <Outlet />
    </Page>
  );
}

/** Бронь открыта панелью поверх своего раздела: у неё свой адрес, по нему ведёт кнопка в напоминании бота. */
function Opened({ back }: { back: "/book" | "/meetings" }) {
  const { id } = useParams({ strict: false });
  const navigate = useNavigate();
  return <BookingSheet id={Number(id) as Id<"bookings">} onClose={() => navigate({ to: back })} />;
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/book" });
  },
});
const book = createRoute({ getParentRoute: () => root, path: "/book", component: BookScreen });
const booked = createRoute({ getParentRoute: () => book, path: "$id", component: () => <Opened back="/book" /> });
const meetings = createRoute({ getParentRoute: () => root, path: "/meetings", component: MeetingsScreen });
const meeting = createRoute({ getParentRoute: () => meetings, path: "$id", component: () => <Opened back="/meetings" /> });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, book.addChildren([booked]), meetings.addChildren([meeting]), settings]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/book" />}>К броням</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
