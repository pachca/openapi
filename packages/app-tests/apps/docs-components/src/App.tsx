import { Fragment, type ComponentType } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Heading, Page, Tabs } from "@pachca/app-react/ui";
import * as actions from "./examples/actions";
import * as calendars from "./examples/calendars";
import * as charts from "./examples/charts";
import * as chat from "./examples/chat";
import * as data from "./examples/data";
import * as feedback from "./examples/feedback";
import * as forms from "./examples/forms";
import * as icons from "./examples/icons";
import * as layout from "./examples/layout";
import * as views from "./examples/views";

const ErrorScreenExample = () => <feedback.ErrorScreenExample error={new Error()} reset={() => {}} />;

const GROUPS: Record<string, Record<string, ComponentType>> = {
  layout,
  actions,
  views,
  forms,
  data,
  charts,
  calendars,
  feedback: { ...feedback, ErrorScreenExample },
  chat,
  icons,
};
const TABS = [
  { value: "layout", label: "Экран" },
  { value: "actions", label: "Действия" },
  { value: "views", label: "Разделы и отбор" },
  { value: "forms", label: "Формы" },
  { value: "data", label: "Данные" },
  { value: "charts", label: "Графики" },
  { value: "calendars", label: "Календари" },
  { value: "feedback", label: "Ответ экрана" },
  { value: "chat", label: "Переписка" },
  { value: "icons", label: "Значки" },
];

/** Группа в адресе после решётки: `#forms`. Один пример: `#forms/SelectExample`. */
export function App() {
  const navigate = useNavigate();
  const [group = "", name = ""] = useLocation().hash.split("/");
  const examples = GROUPS[group] ?? layout;
  const One = GROUPS[group]?.[name];

  if (One === layout.PageExample) return <One />;
  if (One)
    return (
      <Page>
        <One />
      </Page>
    );
  return (
    <Page
      tabs={
        <Tabs
          label="Группы"
          value={group || "layout"}
          onChange={(hash) => navigate({ to: "/requests", hash })}
          items={TABS}
        />
      }
    >
      {Object.entries(examples).map(([title, Example]) => (
        <Fragment key={title}>
          <Heading level={3}>{title.replace("Example", "")}</Heading>
          <Example />
        </Fragment>
      ))}
    </Page>
  );
}
