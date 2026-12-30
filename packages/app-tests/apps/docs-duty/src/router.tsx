import { useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, Loading, NavTabs, Notifications, Page } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { alertsOf, CallSheet } from "./screens/Alerts";
import { CallForm } from "./screens/CallForm";
import { DutyScreen } from "./screens/Duty";
import { HoursScreen } from "./screens/Hours";
import { ShiftSheet } from "./screens/ShiftSheet";
import { NewTeam, SettingsScreen } from "./screens/Settings";
import { useMe } from "./useMe";
import { TeamContext } from "./useTeam";

/**
 * Шапка с разделами и кнопками: «Позвать дежурного», у координатора «Настройки», экран команд и их состава, и последним
 * колокольчик уведомлений.
 * Команду выбирают в строке фильтров раздела, она одна на оба раздела.
 */
function Layout() {
  const meResult = useMe();
  const listResult = useQuery(api.teams.list);
  const list = listResult?.isOk() ? listResult.value : undefined;
  const [picked, setPicked] = useState("");
  const [creating, setCreating] = useState(false);
  const team = list?.teams.find((x) => String(x._id) === picked) ?? list?.teams[0];
  const membersResult = useQuery(api.teams.members, team ? { team: team._id } : "skip");
  const dutyResult = useQuery(api.shifts.now, team ? { team: team._id } : "skip");
  const swapsResult = useQuery(api.swaps.open, team ? { team: team._id } : "skip");
  const callResult = useQuery(api.calls.latest, team ? { team: team._id } : "skip");
  const [calling, setCalling] = useState(false);
  const [showCall, setShowCall] = useState(false);
  const me = meResult?.isOk() ? meResult.value : undefined;
  const members = membersResult?.isOk() ? membersResult.value : undefined;
  const duty = dutyResult?.isOk() ? dutyResult.value : undefined;
  const swaps = swapsResult?.isOk() ? swapsResult.value : undefined;
  const call = callResult?.isOk() ? callResult.value : undefined;
  const [shift, setShift] = useState<Id<"shifts">>();
  if (callResult && callResult.isErr()) return <ErrorScreen error={callResult.error} />;
  if (swapsResult && swapsResult.isErr()) return <ErrorScreen error={swapsResult.error} />;
  if (dutyResult && dutyResult.isErr()) return <ErrorScreen error={dutyResult.error} />;
  if (membersResult && membersResult.isErr()) return <ErrorScreen error={membersResult.error} />;
  if (listResult && listResult.isErr()) return <ErrorScreen error={listResult.error} />;
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const coordinator = list?.coordinator ?? false;

  // Новая команда сразу выбрана
  const created = (id?: Id<"teams">) => {
    setCreating(false);
    if (id) setPicked(String(id));
  };

  const newTeam = creating && <NewTeam onClose={created} />;
  if (list === undefined || me === undefined) return <Loading />;
  if (!team) {
    return (
      <Page>
        <Empty
          icon="calendar"
          title="Команд дежурств пока нет"
          description={coordinator ? "Заведите команду, добавьте в неё сотрудников и назначьте дежурных." : "Координатор графика ещё не завёл команды."}
          actions={
            coordinator && (
              <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
                Новая команда
              </Button>
            )
          }
        />
        {newTeam}
      </Page>
    );
  }

  return (
    <TeamContext value={{ teams: list.teams, team, pick: setPicked, coordinator, me: me.id, openShift: setShift }}>
      <Page
        tabs={
          <NavTabs
            items={[
              { label: "График", render: <Link to="/schedule" /> },
              { label: "Часы", render: <Link to="/hours" /> },
            ]}
          />
        }
        actions={
          <>
            {/* Позвать можно того, чьё дежурство идёт сейчас, если это не ты сам */}
            {duty && duty.userId !== me.id && (
              <Button icon="concierge-bell" onClick={() => setCalling(true)}>
                Позвать дежурного
              </Button>
            )}
            {/* Команды и их состав в настройках, на своём экране: это настройки приложения, а не запись графика */}
            {coordinator && (
              <Button icon="settings" render={<Link to="/settings" />}>
                Настройки
              </Button>
            )}
            {/* Колокольчик последним, у самого правого края шапки */}
            <Notifications items={alertsOf({ call, swaps, me: me.id, onCall: () => setShowCall(true), onShift: setShift })} />
          </>
        }
      >
        <Outlet />
      </Page>
      {calling && duty && <CallForm team={team._id} duty={duty} onClose={() => setCalling(false)} />}
      {showCall && call && <CallSheet call={call} onClose={() => setShowCall(false)} />}
      {shift && <ShiftSheet id={shift} me={me.id} coordinator={coordinator} members={members} onClose={() => setShift(undefined)} />}
      {newTeam}
    </TeamContext>
  );
}

const root = createRootRoute({ component: Layout });
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/schedule" });
  },
});
const schedule = createRoute({ getParentRoute: () => root, path: "/schedule", component: DutyScreen });
const hours = createRoute({ getParentRoute: () => root, path: "/hours", component: HoursScreen });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, schedule, hours, settings]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/schedule" />}>К графику</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
