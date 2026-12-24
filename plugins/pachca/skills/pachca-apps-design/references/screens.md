# Screens from components

Every screen is made of the components of `@pachca/app-react/ui`. A screen starts from a block: a whole part of a screen, one file that `check` and `build` pass on. The components adapt by themselves to the app shown full screen, in the 350-pixel sidebar next to the chat or in the Pachca mobile app, where they take touch. Both themes, the keyboard, loading, a busy button and a refusal are inside them, and the snapshots of `npx pachca-app preview --shots` confirm it. Every block keeps these rules, keep them in your screens too:

1. Data from `useQuery` goes in as it is, `undefined` too: `List`, `Table`, `Board`, the charts and the calendars draw the loading themselves. The panel of a record shows `<Loading />` inside while it is `undefined`. No records: `Empty` that says what to do first. A failed query: `ErrorScreen` of the router.
2. A handler returns the promise of the call: `onClick={() => remove({ id })}`. The button shows it is busy, a refusal comes as a toast, in a form as a line above the button. No `try`, `catch` or busy flag of your own.
3. One `Button variant="primary"` per screen, in `actions` of the header (`Page`), not in the row of filters. On a screen of `Calendar` it goes into `actions` of the calendar; the filters that the screen needs stay in a `Toolbar` above it, on its left, and the search stands in the header.
4. A window is open while it is drawn: `{adding && <NewRequest onClose={() => setAdding(false)} />}`. Deleting asks `confirm` first.

## Which block

The blocks are in the app folder, in `node_modules/@pachca/app-react/dist/blocks`: the table names the file, `README.md` there says what each one is. Read the file of the block before you write the screen: its comment says how the part behaves (what stays on top, what happens in the sidebar and on a phone), its code is the layout. Copy it into `src/screens`, give it your name and put the answer of your query in place of the sample rows at its top. `FilteredList.tsx`, `TableScreen.tsx` and `FormWindow.tsx` have no sample rows: they call functions (`api.tickets.page`), put yours in their place. The same code with shots, and the functions of the list and the table under them, is at <https://dev.pachca.com/guides/apps/blocks.md>.

| The screen shows | Block | With your data |
| --- | --- | --- |
| Sections of the app in tabs, the buttons of the header | `Shell.tsx` | The routes: [Router](#router) |
| More than five sections or sections in groups: settings, a reference | `SideMenu.tsx` | One state or one route per section |
| Records one under another, a search and a filter above them | `FilteredList.tsx` | Read in parts and searched on the server: [List](#list) |
| Several filters, a sort and the view in one row above a list or a table | `FilterBar.tsx` | The first option of a filter is «Все» or the default order |
| Many fields to compare, sort and select: a register, a price list | `TableScreen.tsx` | [Table](#table); with a search and columns hidden in the sidebar: `src/screens/All.tsx` of `docs-requests` |
| Records move through steps, a card changes its column | `StageBoard.tsx` | `onMove` returns the promise of the mutation: `src/screens/Board.tsx` of `docs-purchases` |
| One record, opened from a list, a board, a table, a calendar or a link in a chat | `RecordSheet.tsx` | Its buttons by «The panel of a record» of the skill: `src/screens/Details.tsx` of `docs-purchases`, `src/RequestSheet.tsx` of `docs-requests` |
| A form to add or change a record | `FormWindow.tsx` | With a file: [Form in a window](#form-in-a-window) |
| Who has approved a record and who is next | `Approval.tsx` | Requests with approval as a whole: `docs-requests` |
| How many and how much over a period: a dashboard | `Dashboard.tsx` | The query returns the sums, not the records: a record keeps `month` with an index and the query reads a period by it; the summary of `docs-dashboard` (`server/summary.ts`, `src/screens/Summary.tsx`) |
| Which chart answers which question | `ChartKinds.tsx` | A chart takes rows and functions that read a label and a number from a row |
| Bookings by the hour: rooms, cars, equipment | `Booking.tsx` | `Calendar` with `view="day"` and a row per room: `src/screens/Book.tsx` of `docs-rooms`; a month without `rows` for events by days (releases, deadlines, meetings) and for one person on duty a day |
| Who is away when: vacations, shifts, trips | `Timeline.tsx` | `rows` of `Calendar`, a row per employee: `src/screens/Calendar.tsx` of `docs-vacations`, teams on duty in `src/screens/Duty.tsx` of `docs-duty` |
| Settings for administrators | `SettingsScreen.tsx` | Each setting saved on its own: `src/screens/Settings.tsx` and `TypeSettings.tsx` of `docs-requests` |
| A feed of messages with a reply field | `ChatScreen.tsx` | Earlier messages by `onReachTop` |
| Loading, nothing yet, an error, no rights | `States.tsx` | Rule 1 above |

Whole apps are the ready ones: one employee asks and another approves in `docs-requests`, cards move through columns in `docs-purchases`, `docs-tasks` (a checklist and comments on the card, an export to CSV) and `docs-crm` (sums of the stages, the next step, history), numbers and charts over a period from an uploaded CSV in `docs-dashboard`, who is away when in `docs-vacations` (a row per employee by days, approval), who is on duty by the hour or the whole day and the hours of a month in `docs-duty`, rooms by the hour in `docs-rooms`, a plan of steps in `docs-onboarding`, a shared canvas with stickers and votes in `docs-whiteboard`, a vote with shares in `docs-poll`. A file the table names comes with `--from` and the name of the app without `docs-`, or from the same release by `npm pack` as in step 3 of `pachca-apps`, in `package/dist/examples/<name>/<path>`.

A block shows how a part of a screen is laid out, most of them on sample rows. The sections below show how data gets into it: the router, statuses, a list read in parts, a form with a file, a record, a table that goes on. They call the functions of a sample app (`api.requests.page`, `add`, `upload`): write yours the same way, `page` is below.

## Router

`src/router.tsx` of the template, the one a new folder starts with. One `Page` for all screens with an item of `NavTabs` per section. A new screen is four edits here: its import, a `createRoute`, its name in `addChildren`, an item of `NavTabs` if it is a section. Each section has its own address and `/` redirects to the first one: the list is `/notes`. A record opened from a list is a panel over it (`Sheet`), not a screen. When a message of the bot links to it, the panel gets an address: a route `$id` with `getParentRoute: () => notes`, the list screen draws `<Outlet />` after its list and `onClose` goes back to `/notes`. The link opens the list with the panel over it and the tab stays chosen, as in `src/router.tsx` and `src/RequestSheet.tsx` of `docs-requests`. A tab at `/` is chosen on `/` alone. `defaultErrorComponent` and `defaultNotFoundComponent` serve every screen and keep the tabs. A tab for a role is an item under a condition, `me?.isAdmin && { label: "Настройки", render: … }`, over a query of your own that says who the employee is, as in `src/router.tsx` of `docs-requests`: the tab only hides the section, every function checks the right itself. A ready app with one screen (`docs-purchases`, `docs-vacations`) has its `Page` in the screen file: when it gets a second screen, take this router and turn every `<Page>…</Page>` of that file into `<>…</>`.

```tsx
import { useState } from "react";
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect } from "@tanstack/react-router";
import { Button, Empty, ErrorScreen, NavTabs, Page } from "@pachca/app-react/ui";
import { NoteForm } from "./NoteForm";
import { NotesScreen } from "./screens/Notes";

function Layout() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Page
        tabs={<NavTabs items={[{ label: "Заметки", render: <Link to="/notes" /> }]} />}
        actions={
          <Button variant="primary" narrowIcon="plus" onClick={() => setAdding(true)}>
            Заметка
          </Button>
        }
      >
        <Outlet />
      </Page>
      {adding && <NoteForm onClose={() => setAdding(false)} />}
    </>
  );
}

const root = createRootRoute({ component: Layout });

// У раздела свой адрес, «/» ведёт на первый
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/notes" });
  },
});
const notes = createRoute({ getParentRoute: () => root, path: "/notes", component: NotesScreen });

// Ошибка и неизвестный адрес встают на место экрана, вкладки остаются
export const router = createRouter({
  routeTree: root.addChildren([home, notes]),
  defaultErrorComponent: ({ error, reset }) => <ErrorScreen error={error} onRetry={reset} />,
  defaultNotFoundComponent: () => <Empty title="Такой страницы нет" actions={<Button render={<Link to="/notes" />}>К заметкам</Button>} />,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
```

## Statuses

The key lives in the base. Its name lives in `shared/`, where screens and functions read it (`STATUSES: Record<string, string>`), its colour next to the screens: grey is neutral, blue goes, yellow waits, green is done, red is a refusal. Keep the type `Record<…>`: without it `check` refuses `TONES[x.status]`. A sum and a date are written the Russian way: `sum.toLocaleString("ru-RU")`, `toLocaleDateString("ru-RU", { day: "numeric", month: "long" })`.

```tsx
/** Цвета статусов заявки и состояния шагов согласования. */
export const TONES: Record<string, BadgeProps["tone"]> = { pending: "yellow", approved: "green", rejected: "red", canceled: "gray" };
```

## List

The bar above a list or a table: `count` and the filters on its left, a `Segments` on its right, in `actions`, also when it is the only filter. `count` reads «24 заявки», the form comes from `plural(rows.length, "заявка", "заявки", "заявок")` of `@pachca/app-react/ui`. The main button and the search are not in it: they stand in the app's header, `search` and `actions` of `Page`. Under shared section tabs the screen puts its search there with `<SearchInput head value={query} onChange={setQuery} />`. Never a search as a bare row on the grey background.

```tsx
export function ToolbarExample() {
  const [state, setState] = useState<"open" | "done">("open");
  return (
    <Toolbar
      count={plural(24, "заявка", "заявки", "заявок")}
      actions={
        // Поиск и главная кнопка стоят не здесь, а в шапке экрана: `search` и `actions` у `Page`
        <Segments
          hideLabel
          label="Состояние"
          value={state}
          onChange={setState}
          options={{ open: "Открытые", done: "Готовые" }}
        />
      }
    />
  );
}
```

`hasMore` and `onLoadMore` of `List` read it in parts. Here a button follows the list, so `more="button"` puts a «Показать ещё» row. When nothing follows the list, drop `more`: it asks for the next part by itself as its end comes into view, with a skeleton row last. Numbered pages are `Pagination`. `usePaginatedQuery` loads the first part itself and the next one by `loadMore`: the rows shown stay on the screen and stay live, and a changed filter starts from skeleton rows. `withOptimisticUpdate` changes only the values of `useQuery`, so here a new row comes with the answer of the server. A row opens its record through `render` with a router `Link`, as in `src/screens/Notes.tsx` of the template. The screen itself is a fragment: the `Toolbar`, the `List`, the window of the form.

```tsx
export function ListMoreExample() {
  const requests = usePaginatedQuery(api.requests.page, {}, { initialNumItems: 20 });

  // Под списком кнопка, поэтому продолжение строкой «Показать ещё», а не само при прокрутке
  return (
    <>
      <List ariaLabel="Заявки" empty="Заявок пока нет" hasMore={requests.hasMore} onLoadMore={requests.loadMore} more="button">
        {requests.results?.map((request) => (
          <ListItem key={request._id} title={request.title} />
        ))}
      </List>
      <Button onClick={() => toast("Заявки выгружены")}>Выгрузить</Button>
    </>
  );
}
```

The query hands `paginationOpts` over to `paginate`. The hook fills them in, the screen passes only the other arguments. Filter by the index: rows dropped by code after `paginate` make a page shorter, and an empty one shows as an empty list. A search by a part of a word reads on until the page is full: `filled` in «Показать ещё» at <https://dev.pachca.com/guides/apps/data.md>, called by `server/tickets.ts` under the list at <https://dev.pachca.com/guides/apps/blocks.md>.

```tsx
export const page = query({
  docs: "Заявки страницами, новые сверху",
  callers: { ui: true, api: true },
  db: { read: ["requests"] },
  args: { paginationOpts: paginationOptsValidator },
  returns: v.object({ page: v.array(doc(schema, "requests")), isDone: v.boolean(), continueCursor: v.string() }),
  handler: (ctx, args) => {
    employee(ctx.actor);
    return ctx.db.query("requests").order("desc").paginate(args.paginationOpts);
  },
});
```

## Form in a window

`FormDialog` draws the buttons, shows a refusal above them and closes itself after success: `onSubmit` returns the promise of the mutation. The window is open while it is drawn.

```tsx
export function FormDialogExample() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
        Заявка
      </Button>
      {adding && <NewRequest onClose={() => setAdding(false)} />}
    </>
  );
}

// useForm внутри окна, поэтому каждое открытие начинается с пустой формы
function NewRequest({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", days: null as number | null });
  return (
    <FormDialog
      title="Новая заявка"
      submit="Создать"
      onSubmit={() => add({ title: form.values.title, days: form.values.days ?? undefined })}
      onClose={onClose}
    >
      <Input label="Название" required {...form.field("title")} />
      <NumberInput label="Когда нужно" unit="дней" min={1} {...form.field("days")} />
    </FormDialog>
  );
}
```

A file goes up before the mutation through the app's upload function (a function with `files: "write"` that checks the employee and returns `ctx.files.generateUploadUrl`; there is no built-in one), the mutation gets its id and the table keeps it as `v.file()`. When the mutation refuses, the file is already uploaded: a mutation of your own deletes it if this employee uploaded it and no record refers to it. That mutation, the progress of an upload and a field that saves each file as it is picked: <https://dev.pachca.com/guides/apps/files.md>.

```tsx
export function FileInputExample() {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", files: [] as File[] });

  // Файлы загружаются до мутации, в базу она пишет их идентификаторы
  const submit = async () => {
    const files = await Promise.all(form.values.files.map((file) => pachca.files.upload(api.requests.upload, file)));
    await add({ title: form.values.title, files });
    form.reset();
  };
  return (
    <Card>
      <Form submit="Отправить" onSubmit={submit}>
        <Input label="Договор" required placeholder="Аренда зала" {...form.field("title")} />
        <FileInput
          label="Файлы"
          required
          multiple
          accept=".pdf,.docx"
          maxSize={10 * 1024 * 1024}
          {...form.field("files")}
        />
      </Form>
    </Card>
  );
}
```

## Record

A record opens over its list in a panel, from a row and from a link in a chat alike: the block `RecordSheet.tsx`, and `src/NoteSheet.tsx` of the template with editing in the same panel, a question before typed text is lost and deletion as the last `danger` item of the `Menu` next to «Редактировать». There is no screen of a record and no `Card` of its fields in the body of the page. While the query is `undefined` the panel shows `<Loading />`, a record that is gone an `Empty`. Deleting asks `confirm` and closes the panel. One rare action is an `IconButton` in `headerActions`, several go into a `Menu`. The fields are `Facts`: an empty value shows as «—». The address of a file lives a few minutes, so it is asked for at the click: `pachca.download(await pachca.query(api.<module>.fileUrl, { id }))`. Editing the record in the panel it was opened in and the comments under it: [record.md](record.md).

```tsx
export function FactsExample() {
  const [open, setOpen] = useState(false);
  // Поля записи живут в её панели, а не карточкой на странице
  return (
    <>
      <Button onClick={() => setOpen(true)}>Открыть заявку</Button>
      {open && (
        <Sheet title="Заявка" heading="Ноутбуки для отдела продаж" onClose={() => setOpen(false)}>
          <Facts
            items={[
              { label: "Состояние", icon: "circle-check", value: <Badge tone="yellow">Ждёт согласования</Badge> },
              { label: "Сумма", icon: "banknote", value: "1 248 000 ₽" },
              { label: "Автор", value: <Person name="Анна Орлова" /> },
              { label: "Договор", value: "" },
            ]}
          />
        </Sheet>
      )}
    </>
  );
}
```

## Table

It scrolls sideways by itself, and as the last block of the screen it takes the height left and scrolls inside with its header in place. It goes on by itself like the list. Rows from `usePaginatedQuery` get their order from the query: pass `sort` as its argument, with an index per sorted column, because the screen would order only the rows it has loaded. The screen itself sorts only a short list that is loaded whole. A row opens its record through `rowLink` with a router `Link`, or through `onOpen`. In the sidebar and on a phone keep the first column and the status, a number only when it is short (a count, days): every other column gets `hideWhenNarrow: true`, which hides it in both. A sum in rubles is long, so it waits for the record or the main window of Pachca on a computer. What matters as much as the status (a deadline, who is responsible) goes into the cells left: a `Stack` with the `Badge` and a small line under it («ещё 16 ч»), the person under the title. Give the title `lines={2}`. A table as a whole screen, with a search and a filter above it and its columns hidden in the sidebar: `src/screens/All.tsx` of `docs-requests`.

```tsx
export function TableMoreExample() {
  const requests = usePaginatedQuery(api.requests.page, {}, { initialNumItems: 30 });

  // Таблица последним блоком экрана: следующая часть грузится сама, когда конец показался при прокрутке
  return (
    <Table
      ariaLabel="Заявки"
      rows={requests.results}
      rowKey={(request) => request._id}
      hasMore={requests.hasMore}
      onLoadMore={requests.loadMore}
      columns={[
        { title: "Заявка", cell: (request) => request.title },
        { title: "Дней", cell: (request) => request.days, align: "right", width: 96 },
      ]}
    />
  );
}
```

## Other components

Which component takes which job: «Which component» of the skill. Their main props: «Вид и тема» in `AGENTS.md` of the app folder, all props: `node_modules/@pachca/app-react/dist/ui/<Name>.d.ts`. `check` names a prop that does not exist.
