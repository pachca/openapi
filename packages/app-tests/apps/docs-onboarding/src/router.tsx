import { useEffect, useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { FormsContext, NewMaterial, NewNewcomer, NewTemplate, type FormName } from "./forms";
import { MaterialsScreen } from "./screens/Materials";
import { MyPlanScreen } from "./screens/MyPlan";
import { NewcomerSheet } from "./screens/NewcomerSheet";
import { NewcomersScreen } from "./screens/Newcomers";
import { TemplateScreen } from "./screens/Template";
import { SettingsScreen } from "./screens/Settings";
import { useMe } from "./useMe";

/** Главная кнопка раздела в шапке: что добавить и куда. Её видит только HR. */
const ADD: Record<string, { form: FormName; label: string }> = {
  "/newcomers": { form: "newcomer", label: "Новичок" },
  "/materials": { form: "material", label: "Материал" },
};

function Layout() {
  const meResult = useMe(); // при открытии сервер обновляет имя сотрудника
  const accessResult = useQuery(api.newcomers.access);
  const access = accessResult?.isOk() ? accessResult.value : undefined;
  const refresh = useMutation(api.team.refresh);
  const section = useLocation({ select: (l) => "/" + (l.pathname.split("/")[1] ?? "") });
  const [form, setForm] = useState<FormName>();
  useEffect(() => {
    if (access?.hr) void refresh({}).unwrapOr(null); // список сотрудников для выбора останется прежним
  }, [access?.hr, refresh]);
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (accessResult && accessResult.isErr()) return <ErrorScreen error={accessResult.error} />;
  const add = access?.hr ? ADD[section] : undefined;

  return (
    <FormsContext value={setForm}>
      <Page
        tabs={
          <NavTabs
            items={[
              { label: "Мой план", render: <Link to="/plan" /> },
              { label: "Материалы", render: <Link to="/materials" /> },
              // Вкладки зависят от роли только для удобства: право проверяет каждая функция
              (access?.hr || access?.mentor) && { label: "Новички", render: <Link to="/newcomers" /> },
            ]}
          />
        }
        actions={
          <>
            {/* Шаблоны планов в настройках, на своём экране: кнопка только у HR, право проверяет каждая функция */}
            {access?.hr && (
              <Button icon="settings" render={<Link to="/settings" />}>
                Настройки
              </Button>
            )}
            {add && (
              <Button variant="primary" icon="plus" onClick={() => setForm(add.form)}>
                {add.label}
              </Button>
            )}
          </>
        }
      >
        <Outlet />
      </Page>
      {form === "newcomer" && <NewNewcomer onClose={() => setForm(undefined)} />}
      {form === "template" && <NewTemplate onClose={() => setForm(undefined)} />}
      {form === "material" && <NewMaterial onClose={() => setForm(undefined)} />}
    </FormsContext>
  );
}

const root = createRootRoute({ component: Layout });

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/plan" });
  },
});
const plan = createRoute({ getParentRoute: () => root, path: "/plan", component: MyPlanScreen });
const materials = createRoute({ getParentRoute: () => root, path: "/materials", component: MaterialsScreen });
const newcomers = createRoute({ getParentRoute: () => root, path: "/newcomers", component: NewcomersScreen });
// План новичка панелью поверх списка: по этому адресу ведёт кнопка в сообщении бота наставнику
const newcomer = createRoute({ getParentRoute: () => newcomers, path: "$id", component: NewcomerSheet });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });
const template = createRoute({ getParentRoute: () => root, path: "/settings/templates/$id", component: TemplateScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, plan, materials, newcomers.addChildren([newcomer]), settings, template]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/plan" />}>К плану</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
