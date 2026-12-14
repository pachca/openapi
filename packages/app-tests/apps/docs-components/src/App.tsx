import { Fragment, type ComponentType } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Button, Card, Grid, Heading, Page, Row, Tabs } from "@pachca/app-react/ui";
import { BLOCKS } from "./blocks";
import * as actions from "./examples/actions";
import * as calendars from "./examples/calendars";
import * as canvas from "./examples/canvas";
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
  canvas,
  feedback: { ...feedback, ErrorScreenExample },
  chat,
  icons,
};
const TABS = [
  { value: "blocks", label: "Блоки" },
  { value: "layout", label: "Экран" },
  { value: "actions", label: "Действия" },
  { value: "views", label: "Разделы и отбор" },
  { value: "forms", label: "Формы" },
  { value: "data", label: "Данные" },
  { value: "charts", label: "Графики" },
  { value: "calendars", label: "Календари" },
  { value: "canvas", label: "Доска" },
  { value: "feedback", label: "Ответ экрана" },
  { value: "chat", label: "Переписка" },
  { value: "icons", label: "Значки" },
];

/** Блоки экрана: каждый открывается один по своему адресу, `#blocks/TableScreen`, потому что занимает экран целиком. */
function BlocksIndex() {
  return (
    <Card title="Блоки экрана" description="Целые части экрана из компонентов. Каждый блок это файл в src/blocks, его берут за основу своего экрана.">
      <Grid min={220}>
        {Object.entries(BLOCKS).map(([name, { title }]) => (
          <Row key={name}>
            <Button variant="link" render={<Link to="/requests" hash={`blocks/${name}`} />}>
              {title}
            </Button>
          </Row>
        ))}
      </Grid>
    </Card>
  );
}

/** Группа в адресе после решётки: `#forms`. Один пример: `#forms/SelectExample`. Один блок: `#blocks/TableScreen`. */
export function App() {
  const navigate = useNavigate();
  const [group = "", name = ""] = useLocation().hash.split("/");
  const examples = GROUPS[group] ?? layout;
  const Block = group === "blocks" ? BLOCKS[name] : undefined;
  const One = GROUPS[group]?.[name];

  // Каркас рисует свою шапку сам, остальные блоки встают в общий экран, как в приложении
  if (Block?.screen) return <Block.block />;
  if (Block)
    return (
      <Page>
        <Block.block />
      </Page>
    );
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
          ariaLabel="Группы"
          value={group || "layout"}
          onChange={(hash) => navigate({ to: "/requests", hash })}
          items={TABS}
        />
      }
    >
      {group === "blocks" ? (
        <BlocksIndex />
      ) : (
        Object.entries(examples).map(([title, Example]) => (
          <Fragment key={title}>
            <Heading level={3}>{title.replace("Example", "")}</Heading>
            <Example />
          </Fragment>
        ))
      )}
    </Page>
  );
}
