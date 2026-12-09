# Screens from components

Every screen is made of the components of `@pachca/app-react/ui`. The blocks below are whole files of the ready app `docs-screens`, and the part of its server that pages a list. `check` and `build` pass on that app. Copy a block, put in your fields and texts, keep the components. The components adapt by themselves to the app shown full screen, in the 350-pixel sidebar next to the chat or in the Pachca mobile app, where they take touch. Both themes, the keyboard, loading, a busy button and a refusal are inside them, and the snapshots of `npx pachca-app preview --shots` confirm it. Every block keeps these rules, keep them in your screens too:

1. Data from `useQuery` goes in as it is, `undefined` too: `List`, `Table`, `Board`, the charts and the calendars draw the loading themselves. A screen of one record returns `<Loading />` while it is `undefined`. No records: `Empty` that says what to do first. A failed query: `ErrorScreen` of the router.
2. A handler returns the promise of the call: `onClick={() => remove({ id })}`. The button shows it is busy, a refusal comes as a toast, in a form as a line above the button. No `try`, `catch` or busy flag of your own.
3. One `Button variant="primary"` per screen, in `actions` of `Toolbar`. On a screen of `CalendarWeek`, `CalendarMonth` or `Timeline` it goes into `actions` of the calendar, with no `Toolbar` above it. Filters stand on the left of it.
4. A window is open while it is drawn: `{adding && <NewItem onClose={() => setAdding(false)} />}`. Deleting asks `confirm` first.

## Which block

| The screen shows                                                        | Take                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Several sections with tabs, a screen of one record at its own address   | [Router](#router)                                                                                                                                                                                                                                                                          |
| Records one under another, each with a status, a filter above them      | [List](#list)                                                                                                                                                                                                                                                                              |
| A form to add a record, with a file                                     | [Form in a window](#form-in-a-window)                                                                                                                                                                                                                                                      |
| One record in full: its fields, its file, deletion                      | [Record](#record)                                                                                                                                                                                                                                                                          |
| Many fields to compare: a register, a price list                        | [Table](#table)                                                                                                                                                                                                                                                                            |
| Records move through steps, a card changes its column                   | `src/screens/Board.tsx` of `docs-screens`: `Board` of `BoardCard`                                                                                                                                                                                                                          |
| How many and how much: a dashboard                                      | `Grid` of `Stat` with `trend` (`src/screens/Numbers.tsx` of `docs-screens`), below it a `Card` per chart: `BarChart`, `LineChart`, `DonutChart` (it counts the newest 500 records on the screen. Past that, a record keeps `month` with an index and a query returns the sums of a period) |
| Time: bookings by the hour, events by days, who is away or on duty when | `CalendarWeek` for bookings, `CalendarMonth` for events by days (releases, deadlines, meetings), `Timeline` for who is when: vacations, duty, trips, a row per employee                                                                                                                    |
| Who has approved a record and who is next                               | `Steps` in the `Card` of the record. Requests with approval as a whole: `docs-requests`                                                                                                                                                                                                    |
| Settings for administrators: a switch, employees found in Pachca        | `src/screens/Settings.tsx` and `server/settings.ts` of `docs-screens`                                                                                                                                                                                                                      |

Other shapes are ready apps: one employee asks and another approves in `docs-requests`, a month by days in `docs-vacations`, notes with likes in `docs-ideas`, a vote with shares in `docs-poll`. The blocks call the rest of `server/items.ts` (`list`, `get`, `add`, `discard`, `remove`, `fileUrl`, each record with `ownerName` and `canEdit`). It needs `schema.ts`, `server/people.ts`, `server/notify.ts`, `server/lib/access.ts` and the bot rights `users:read` and `messages:create` in `manifest.ts`, the router needs `src/useMe.ts`. These files and every file the table names come with `--from screens`, or from the same release by `npm pack` as in step 3 of the skill, in `package/dist/examples/screens/<path>`.

<!-- prettier-ignore-start -->
## Router

`src/router.tsx`. One `Page` for all screens with a `NavTab` per section. A new screen is four edits here: its import, a `createRoute`, its name in `addChildren`, a `NavTab` if it is a section. Each section has its own address and `/` redirects to the first one: the list is `/items`, the screen of one record `/items/$id` under it, so the tab of the section stays chosen on the record. A tab at `/` is chosen on `/` alone. `defaultErrorComponent` and `defaultNotFoundComponent` serve every screen and keep the tabs. A ready app with one screen (`docs-purchases`, `docs-vacations`, `docs-poll`, `docs-ideas`) has its `Page` in the screen file: when it gets a second screen, take this router and turn every `<Page>…</Page>` of that file into `<>…</>`.

```tsx
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTab, NavTabs, Page } from "@pachca/app-react/ui";
import { BoardScreen } from "./screens/Board";
import { CardScreen } from "./screens/Card";
import { ListScreen } from "./screens/List";
import { NumbersScreen } from "./screens/Numbers";
import { SettingsScreen } from "./screens/Settings";
import { TableScreen } from "./screens/Table";
import { useMe } from "./useMe";

function Layout() {
  const me = useMe();
  return (
    <Page
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/items" />}>Список</NavTab>
          <NavTab render={<Link to="/board" />}>Доска</NavTab>
          <NavTab render={<Link to="/table" />}>Таблица</NavTab>
          <NavTab render={<Link to="/numbers" />}>Сводка</NavTab>
          {me?.isAdmin && <NavTab render={<Link to="/settings" />}>Настройки</NavTab>}
        </NavTabs>
      }
    >
      <Outlet />
    </Page>
  );
}

const root = createRootRoute({ component: Layout });

const home = createRoute({ getParentRoute: () => root, path: "/", beforeLoad: () => { throw redirect({ to: "/items" }); } });
const list = createRoute({ getParentRoute: () => root, path: "/items", component: ListScreen });
const board = createRoute({ getParentRoute: () => root, path: "/board", component: BoardScreen });
const table = createRoute({ getParentRoute: () => root, path: "/table", component: TableScreen });
const numbers = createRoute({ getParentRoute: () => root, path: "/numbers", component: NumbersScreen });
const settings = createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsScreen });
const card = createRoute({ getParentRoute: () => root, path: "/items/$id", component: CardScreen });

export const router = createRouter({
  routeTree: root.addChildren([home, list, board, table, numbers, settings, card]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" action={<Button render={<Link to="/items" />}>К списку</Button>} />,
});

declare module "@tanstack/react-router" { interface Register { router: typeof router } }
```

## Statuses

`shared/items.ts`: the key lives in the base, the name and the colour live here, screens and functions read them, and `money` and `day` write a sum and a date the Russian way. Keep both types: without `Record<…>` `check` refuses `TONES[x.status]`.

```tsx
/** Статусы по порядку: ключ лежит в базе, название видно на экране. */
export const STATUSES: Record<string, string> = { new: "Новая", doing: "В работе", done: "Готово" };

/** Цвет статуса: серый, синий идёт, жёлтый ждёт, зелёный готово, красный отказ. */
export const TONES: Record<string, "gray" | "blue" | "yellow" | "green" | "red"> = { new: "yellow", doing: "blue", done: "green" };

/** 48000 → «48 000 ₽» */
export const money = (sum: number): string => `${sum.toLocaleString("ru-RU")} ₽`;

/** 2026-12-10 → «10 декабря» */
export const day = (date: string): string => new Date(`${date}T12:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
```

## List

`src/screens/List.tsx`. A row opens its record through `render` with a router `Link`. `LoadMore` asks for 50 more at the end of the list, `shown` keeps the part on the screen while the next one loads, and another status starts from the first part. The query `page` of `server/items.ts` reads one row more than `limit`: that row says the list goes on.

```tsx
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Avatar, Button, Empty, Filter, List, ListItem, LoadMore, Badge, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { money, STATUSES, TONES } from "../../shared/items";
import { NewItem } from "./NewItem";

export function ListScreen() {
  const [args, setArgs] = useState({ status: "all", limit: 50 });
  const page = useQuery(api.items.page, args);
  const [shown, setShown] = useState(page);
  if (page !== shown && (page || args.limit === 50)) setShown(page); // пока грузится продолжение, на экране прежняя часть
  const [adding, setAdding] = useState(false);

  return (
    <>
      <Toolbar actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Запись</Button>}>
        <Filter label="Статус" value={args.status} onChange={(status) => setArgs({ status, limit: 50 })} options={{ all: "Все", ...STATUSES }} />
      </Toolbar>
      <List label="Записи" empty={<Empty icon="list" title="Здесь пока пусто" description="Добавьте запись, её увидят все сотрудники" />}>
        {shown?.items.map((x) => (
          <ListItem
            key={x._id}
            render={<Link to="/items/$id" params={{ id: String(x._id) }} />}
            start={<Avatar name={x.ownerName} />}
            title={x.title}
            badge={<Badge tone={TONES[x.status]}>{STATUSES[x.status]}</Badge>}
            description={x.ownerName}
            meta={money(x.sum)}
          />
        ))}
      </List>
      <LoadMore hasMore={shown?.more ?? false} onLoad={() => setArgs({ ...args, limit: args.limit + 50 })} />
      {adding && <NewItem onClose={() => setAdding(false)} />}
    </>
  );
}
```

```tsx
/** Начало списка, от новых к старым: экран растит `limit` по «Показать ещё». Лишняя строка говорит, что список не кончился. */
export const page = query({
  args: { status: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const me = employee(ctx.actor);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), MAX);
    const all = ctx.db.query("items");
    const chosen = args.status === "all" ? all : all.withIndex("by_status", (q) => q.eq("status", args.status));
    const rows = await chosen.order("desc").take(limit + 1);
    return { items: await named(ctx, me, rows.slice(0, limit)), more: rows.length > limit && limit < MAX };
  },
});
```

## Form in a window

`src/screens/NewItem.tsx`. `FormDialog` draws the button, shows a refusal above it and closes itself after success. The file goes up before the mutation, the table keeps it as `file: v.optional(v.file())`. When the mutation refuses, the file is already uploaded: `discard` deletes it if this employee uploaded it and no record refers to it (the index `by_file`).

```tsx
import { useMutation } from "@pachca/app-react";
import { DateInput, FileInput, FormDialog, Input, NumberInput, Row, toast, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function NewItem({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.items.add);
  const discard = useMutation(api.items.discard);
  const form = useForm({ title: "", sum: null as number | null, dueOn: "", files: [] as File[] });

  const submit = async () => {
    const { title, sum, dueOn, files } = form.values;
    const file = files[0] && (await pachca.files.upload(files[0]));
    await add({ title, sum: sum ?? 0, dueOn: dueOn || undefined, file }).catch(async (e) => {
      if (file) await discard({ file }).catch(() => {}); // запись не добавлена, файл больше не нужен
      throw e;
    });
    toast("Запись добавлена", { tone: "success" });
  };

  return (
    <FormDialog title="Новая запись" submit="Добавить" onSubmit={submit} onClose={onClose}>
      <Input label="Название" required maxLength={120} {...form.field("title")} />
      <Row align="start">
        <NumberInput label="Сумма" unit="₽" required min={0} {...form.field("sum")} />
        <DateInput label="Срок" {...form.field("dueOn")} />
      </Row>
      <FileInput label="Файл" maxSize={10 * 1024 * 1024} {...form.field("files")} />
    </FormDialog>
  );
}
```

## Record

`src/screens/Card.tsx`, the address `/items/$id`. A narrow `Page` inside the shared one. The way back is a `ghost` button. One rare action is an `IconButton` in `actions` of the card, several go into a `Menu` with `trigger={<IconButton icon="ellipsis" label="Действия" />}`. An empty value in `Facts` shows as «—». The file address lives a few minutes, so it is asked for at the click.

```tsx
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import type { Id } from "@pachca/app-sdk";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Card, confirm, Empty, Facts, IconButton, Loading, Page, Person, Badge, toast } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { day, money, STATUSES, TONES } from "../../shared/items";

export function CardScreen() {
  const id = Number(useParams({ from: "/items/$id" }).id) as Id<"items">;
  const item = useQuery(api.items.get, { id });
  const remove = useMutation(api.items.remove);
  const navigate = useNavigate();

  if (item === undefined) return <Loading />;
  if (item === null) return <Empty title="Записи нет" action={<Button render={<Link to="/items" />}>К списку</Button>} />;

  const openFile = async () => pachca.download(await pachca.query(api.items.fileUrl, { id }));
  const drop = async () => {
    const yes = await confirm({ title: "Удаление записи", text: "Она пропадёт у всех. Действие нельзя отменить.", confirm: "Удалить", danger: true });
    if (!yes) return;
    await remove({ id });
    await navigate({ to: "/items" });
    toast("Запись удалена", { tone: "success" });
  };

  return (
    <Page width="narrow">
      <Button variant="ghost" icon="arrow-left" render={<Link to="/items" />}>К списку</Button>
      <Card title={item.title} actions={item.canEdit && <IconButton icon="trash-2" label="Удалить" tone="danger" onClick={drop} />}>
        <Facts
          items={[
            { label: "Статус", value: <Badge tone={TONES[item.status]}>{STATUSES[item.status]}</Badge> },
            { label: "Сумма", value: money(item.sum) },
            { label: "Срок", value: item.dueOn && day(item.dueOn) },
            { label: "Кто завёл", value: <Person name={item.ownerName} /> },
            { label: "Файл", value: item.file && <Button variant="link" onClick={openFile}>{item.fileName}</Button> },
          ]}
        />
      </Card>
    </Page>
  );
}
```

## Table

`src/screens/Table.tsx`. It scrolls sideways by itself. In the sidebar and on a phone keep the first column and the status, a number only when it is short (a count, days): every other column gets `hideInPanel: true`, which hides it in both. A sum in rubles is long, so it waits for the record or the main window of Pachca on a computer.

```tsx
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { Empty, LoadMore, Person, Table, Badge } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { day, money, STATUSES, TONES } from "../../shared/items";

export function TableScreen() {
  const [limit, setLimit] = useState(50);
  const page = useQuery(api.items.page, { status: "all", limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится продолжение, на экране прежняя часть

  return (
    <>
      <Table
        label="Записи"
        rows={shown?.items}
        rowKey={(x) => x._id}
        rowLink={(x) => <Link to="/items/$id" params={{ id: String(x._id) }} />}
        empty={<Empty icon="table-2" title="Записей пока нет" description="Добавьте первую на вкладке «Список»" />}
        columns={[
          { title: "Название", cell: (x) => x.title },
          { title: "Статус", cell: (x) => <Badge tone={TONES[x.status]}>{STATUSES[x.status]}</Badge> },
          { title: "Кто завёл", cell: (x) => <Person name={x.ownerName} />, hideInPanel: true },
          { title: "Срок", cell: (x) => x.dueOn && day(x.dueOn), hideInPanel: true },
          { title: "Сумма", cell: (x) => money(x.sum), align: "right", hideInPanel: true },
        ]}
      />
      <LoadMore hasMore={shown?.more ?? false} onLoad={() => setLimit(limit + 50)} />
    </>
  );
}
```
<!-- prettier-ignore-end -->

## All components by purpose

- Screen: `Page`, `Toolbar`, `Card`, `Stack`, `Row`, `Grid`, `Heading`, `Text`, `Divider`, `Accordion` and `Collapsible` (parts that open by a click), `Markdown` (a text as Pachca shows it, HTML in it stays text) in `ExpandableText` (a long text cut to «Подробнее»)
- Sections and filters: `NavTabs`, `NavTab`, `Tabs`, `Breadcrumb`, `Sidebar` (a side menu of sections with groups), `Carousel`, `Filter`, `FilterMulti`, `SearchInput`
- Records: `List`, `ListItem`, `LoadMore`, `Pagination`, `Table` (sort, selection, `maxHeight`), `Board`, `BoardCard`, `Facts`, `SettingsRow`, `Stat`, `Progress`, `Steps`
- Charts and calendars: `BarChart`, `LineChart`, `DonutChart`, `PieChart`, `RadialChart`, `RadarChart`, `Sparkline` (a small line in a table row, in `Stat` it is `trend`), `CalendarWeek`, `CalendarMonth`, `Timeline`, `weekStart` (the Monday for the query of a week)
- Values: `Badge` (a status pill), `Tag` (a Pachca tag: a colored dot and a name; in a field give `color` to the options of `MultiSelect`), `Counter`, `Dot`, `Person`, `PersonCard` (an employee's card on hovering or tapping `Person` or `Avatar`), `Avatar`, `AvatarGroup`, `EmojiIcon`, `Icon`, `Kbd`, `CodeBlock`
- Chat blocks: `Message`, `Bubble`, `Marker`, `Attachment`, `MessageScroller`, `Trace` (the progress of an assistant's work), `Questionnaire`
- Actions: `Button`, `IconButton`, `CopyButton`, `Toggle`, `ButtonGroup`, `Menu`, `ContextMenu` and `HoverCard` (only add to a button: no right click or hover on a phone), `Popover`, `Tooltip`
- Form: `useForm`, `Form`, `FormDialog`, `Field` (around a control of your own), `Input`, `Textarea`, `NumberInput`, `Slider`, `RangeSlider`, `DateInput` (dates from `today` and `addDays`), `DateRangeInput`, `TimeInput`, `FileInput`, `Checkbox`, `Switch`, `CopyField` (a value to copy: an address, a key)
- Choice: `Select`, `Combobox`, `MultiSelect`, `RadioGroup`, `SegmentedControl`, `ToggleGroup`, `Calendar` (an open month to pick a day), `OtpInput` (a code from an SMS), `PeopleSelect`, `PeopleMultiSelect`
- Answer: `Dialog`, `Sheet` (a panel on the right with the details of a record), `Drawer` (a panel from the bottom for a short choice), `Command` (a search over commands), `confirm`, `toast`, `Banner`, `Empty`, `Loading`, `Skeleton`, `Spinner`, `ErrorScreen`, `errorText`

Their main props and the rules of a dashboard and of the calendars: «Вид и тема» in `AGENTS.md` of the app folder, all props: `node_modules/@pachca/app-react/dist/ui/<Name>.d.ts`. `check` names a prop that does not exist. A short example of each: `src/examples/*.tsx` of the app `docs-components` in the same repository. A chart draws its legend, tooltip, loading and the table for a screen reader itself: no chart library and no table of your own for it. Something no component covers (notes on a board, a seat map): your own markup with your own classes in `src/styles.css`, colours by `--pachca-*`.
