---
name: pachca-apps-design
description: 'Дизайн экранов приложений Пачки: какой компонент взять под задачу, как сложить экран, ширина экрана, сайдбар рядом с чатом, телефон и касание, дизайн-система Пачки и цвет пространства или свой стиль (цвета, шрифт, логотип), своя вёрстка рядом с компонентами, проверка снимками. Когда: «какой компонент взять для экрана приложения», «список или таблица в приложении», «сделай экран удобным на телефоне», «в сайдбаре всё съезжает», «в цветах нашей компании, не в стиле Пачки», «добавь наш логотип и шрифт», «поменяй вид приложения», «верни как в Пачке», "which component for a Pachca app", "a custom theme for the Pachca app", "make the Pachca app look like our brand", "the Pachca app breaks on a phone". Not for: whether it is an app, the first answer, schema, functions, rights, the bot, the copy, consent, access, later changes of data, functions or rights, refusals → pachca-apps; a report or slides to read once → pachca-reports.'
---

# Screens and the look of a Pachca app

Every screen of a Pachca app is made of the components of `@pachca/app-react/ui`, Pachca's design system. They look like Pachca in both themes and take the workspace colour, rebuild themselves in the 350-pixel sidebar next to a chat and on a phone, take touch, the keyboard and a screen reader, and draw loading, a busy button and a refusal. This skill decides which component takes which job, how a screen is put together, how wide it is, what changes in the sidebar and on a phone, and how the look changes. The app itself (is it an app, the schema, functions, rights, the bot, the copy, the upload) is `pachca-apps`: this skill is its step 4 and the look line of its step 2.

| What you need to know | Where it is |
| --- | --- |
| Props of a component, all its values | «Вид и тема» in `AGENTS.md` and `node_modules/@pachca/app-react/dist/ui/<Name>.d.ts` of the app folder |
| Whole parts of a screen to start from, how data gets in | [screens.md](references/screens.md): which block, then its file in `dist/blocks` of the same package |
| A record edited in its panel, comments under it, a chat | [record.md](references/record.md) |
| The person's own style, a logo, own markup | [look.md](references/look.md) |
| The sidebar, the phone, Pachca's corner | <https://dev.pachca.com/guides/apps/sizes.md> |
| Themes, the workspace colour, own colours, Tailwind | <https://dev.pachca.com/guides/apps/styles.md> |
| The router, links, what the frame allows | <https://dev.pachca.com/guides/apps/interface.md> |
| Shots and their report | <https://dev.pachca.com/guides/apps/preview.md> |

The props and the blocks match the SDK installed in the folder; <https://dev.pachca.com/guides/apps/components.md> lists every component in one table, and <https://dev.pachca.com/guides/apps/blocks.md> shows the same blocks with shots and their code.

Speak to the person of what colleagues see and do: «список заявок с фильтром по статусу», «окно с формой», not of components.

## When to use

- A screen is built or changed: which component, the layout, the width, the first screen.
- The look: Pachca's design system or the team's colours, font and logo, «верни как в Пачке».
- A screen breaks in the sidebar or on a phone: a cut label, a page that scrolls sideways, a lost button, something that works only by hover.

## Which component

Choose by the shape of the task, not by its topic. The props: `AGENTS.md` and the pages above.

Many records:

| The screen shows | Take |
| --- | --- |
| Records one under another: a title, a status, a person, a sum; a row opens a record | `List` of `ListItem`. The sidebar and a phone read it best |
| Many fields to compare, sort or select several | `Table`. From four or five fields, or when people compare columns |
| Records that move through steps, the column is their status | `Board` of `BoardCard`, a comment on a card in its `note`, counts (comments, a checklist «1/2», an attachment) in `counters`, a contact or a department under the title in `description`. A sum of the stage is the `description` of the column, «+» in the column's row is `onAdd` (who may add where, `canAdd`), its «…» is `columnMenu`. When the status is only a fact, a `List` with a `Segments` reads better |
| Cards of one size: a catalog, projects, people | `Grid` of `Card`; a short row of them in a band, news or screenshots: `Carousel` |
| A vote, a choice of a date, a quiz question | `Poll`: the share fills the row of an option, on the right who chose and the percent; `multiple` or `confirm` (the vote is final) send by a button, a picture sits in the row, `onAdd` lets people add options |
| A filter «only mine» over a list or board | `<Switch label="Только мои">` in the filter row of the `Toolbar`, after its `Select` filters, not on the right in `actions`, and not `Segments` «Все / Мои»: a chosen segment reads as a section, not as a filter |
| The author types a list: answers to choose from, checklist items, stages and categories | `ListInput`, never a `Textarea` with an item per line parsed on the server (the function takes `v.array`): one bordered list: add, remove, reorder, a picture per option, mark the right one; `colors` gives a row a colour, picked in a `ColorPicker` of the tag colours of Pachca (`COLORS`, a colour's name from `colorName`) |
| The result of a vote on its card in a list, a ranking in a summary | `BarList`: a name, a share and a thin bar per row; a row without a `value` is a circle: results are still hidden. `tone="blue"` with `icon="check"` is the employee's own option, `green` with `circle-check` the right answer, `yellow` with `trophy` the winner |
| What a chat message of the app shows, next to the button that sends it | `Widget` with the `widget` function and its `args`: the same blocks as in the chat. `person` gives names and pictures by id |
| A shared canvas people arrange by hand: a brainstorm with votes, a retro, a flowchart | `Whiteboard`, alone on its `Page`: below the table |
| Events by days: releases, deadlines, meetings; a duty schedule with one person a day | `Calendar` (a month); `calendarRange` gives the days to load. On duty: the `title` of the event is the name, so every day and the phone show who it is |
| Bookings by the hour: a room, a car | `Calendar view="day"` with `rows`, a row per room (`icon="door-open"`, the seats and the screen in `description`), so free time of every room shows at once; a free slot gives `row` and `time` and opens the form, a booking opens in `Sheet`; only the office is a `Select` in a `Toolbar` above it. On a phone a row keeps its name, the hours scroll sideways. One room by the week is `view="week"` without `rows`, `weekStart` gives the Monday for its query |
| Who is when, several people on the same day: vacations, shifts, trips | `Calendar` with `rows`, a row per employee; on a phone a row keeps only the avatar. What waits for approval is `pending: true` (hatched), a `legend` under the grid names the colours and the hatching; overlaps are red day numbers in the header (`warnDays`, named in the `legend` with `warn`), never a banner between the filters and the calendar, filters on the left of the `Toolbar` (kinds and tags as dropdowns, «Только на согласовании» a `Switch`) |
| A list or a table that goes on | `hasMore` and `onLoadMore` of `List` or `Table`: the next part loads by itself on scroll when nothing follows it, `more="button"` («Показать ещё») when blocks or buttons follow; numbered pages when people jump to «страница 7»: `Pagination`; after a grid of cards: `LoadMore` |

`Whiteboard` holds stickers with authors, text, shapes, straight and elbow arrows, tables, pictures (with `onUpload`), drawing, sections and emoji stamps as votes. Its `items` are table rows, `onChange` comes once per action and `applyWhiteboardChanges` gives the list for `withOptimisticUpdate`; `whiteboardVotes` counts the stamps on each sticker. `comments` and `onComment` turn on comment threads pinned to a place of the board: the pin, the thread and its reply field are drawn by the component, and a read-only board can be commented too. `WhiteboardPreview` goes on the card of a board in a list, `WhiteboardTemplateInput` picks a template in the form of a new board and `copyWhiteboardItems` gives its items new keys. The whole app: `docs-whiteboard`.

One record:

| The screen shows | Take |
| --- | --- |
| Who approved and who is next, the stages of a process | `Steps` in the panel of the record |
| A long form with a live preview, a poll with its turnout and participants beside it | `Split` in a full-width `Page`: the main column and `aside` 320 on the right, `footer` under both; in a narrow window `aside` goes under the main column, above it (`narrow="above"`) or hides (`narrow="hidden"`) |
| One record, from a card of a board, a row of a list or a table, a booking, a link in a chat | `Sheet` over the list, always: never a screen of its own, never a `Card` in the body of the page, never a `Dialog` (that is for a form or a question). What goes in it: below |
| A short choice from the bottom, filters on a phone | `Drawer` |
| Settings | `Card` of `SettingsRow`: a `Switch`, a `Select` or a button sit on the right, a `Textarea`, `CopyField`, `Checkbox`es go under the text by themselves; `start` takes an `Avatar` for the header row. A switch or a choice saves at once, so follow each with `toast("Изменения сохранены", { tone: "success" })`, or people look for a «Сохранить». Rare ones in `Collapsible`, groups in `Accordion` |
| Parts of a screen | `Heading` over a part, `Text` for a paragraph, `Stack` and `Row` for own groups, `Divider` between parts |
| A value to copy: an address, a key, a link | `CopyField`, a button alone `CopyButton`; code the app shows: `CodeBlock` |

The panel of a record, from the top:

1. `title` says what it is («Заявка»), `description` its number or date.
2. `heading` is what the panel was opened for, in large type: the name of the record, and for a record without a name (a note, a question) its own text. Under it `actions`: one main button (its chat or «Редактировать») and a `Menu` of the rest. A record with a face or a picture adds `media` with an `Avatar` and `headingDescription`, everything centred.
3. A description if it has one (a long one in `ExpandableText`), then `Facts`: an `icon` for a short value (a sum, a date, a status), none for a long text, a person, a picture or tags. `Divider` between groups of them.
4. When the record has lists (comments, history, members, stages), the `Tabs` come right under the block of item 2 (or first when there is none), and the description and `Facts` move into a first tab «Инфо»: tabs never stand below facts, `Sheet` warns about it. The tabs stay on top directly in the `Sheet`: the search is `Tabs search` with `SearchInput filter` (it is drawn in a `Sheet` only), the rows are a `List`.

The buttons of a panel stand in three places, and there is no fourth. Under the name, in `actions`: what the employee came to do, one button or two for a decision («Согласовать», «Отклонить»), the rest behind the `Menu` next to them. In the header, `headerActions`: rare actions as icons, one an `IconButton`, several a `Menu`. Under the fields on the left: the button of a form, `Form` puts it there itself in a `Sheet`. A row of buttons at the bottom right belongs to a `Dialog` only; Deleting the record is the last item of that `Menu`, `danger`, after a `"divider"`, with «Редактировать» just above it when it sits in the menu; other actions go above the divider without a group label; the status of a record (its board column, its stage) is a `<Select label="Статус" hideLabel>` first in `actions`, its options with `start={<Dot tone />}`, shaped like the buttons beside it, with «Редактировать» and deleting in the `Menu` next to it (a link such as the record's chat may stay a button), and `Facts` do not repeat it; every record of a `Board` has it, since a phone cannot drag cards; `footer` of a `Sheet` holds only a link row. Editing stays in the same `Sheet`: `onBack`, `unsaved={editing && form.changed}` (the panel asks before typed text is lost) and a `Form` with `disabled={!form.changed}`, which goes back by `onBack` itself after saving. A name that can outgrow one line is a `Textarea` with `rows={1}`.

`CopyButton` as an icon turns into a check and confirms with a toast, the labelled one (`variant="button"`) can be `wide` under a description in a card or a dialog, `copiedLabel` changes its «Скопировано». `CodeBlock` colours code in Pachca's colours and guesses the language without `language`; it scrolls long lines sideways and has a «Переносить строки» button: do not pre-wrap them.

Input:

| The task | Take |
| --- | --- |
| A new record or an edit | `FormDialog`: it shows a refusal above its button and closes itself after success |
| A form that stays on the screen: settings, a comment above a list | `Form` in a `Card`; a long form that is the whole screen (create, edit): `Form` with `head` in a `Page` with `title` and `back`, the submit button stands in the head |
| The values of a form | `useForm`, `{...form.field("title")}`, for a flag `{...form.check("ok")}` |
| Text, a number | `Input`, `Textarea`, `NumberInput` with `unit`, a code from an SMS `OtpInput`: `onComplete` checks it, a refusal shows under the cells, an accepted code turns green |
| A number within limits where the place on a scale matters | `Slider`, from and to `RangeSlider`. An exact sum is a `NumberInput` |
| A date, a period, a time | `DateInput` (days from `today` and `addDays`), `DateRangeInput`, `TimeInput`; an open month on the screen: `DateInput inline`; near dates (a booking) without the year arrows: `yearArrows={false}` |
| A photo, a scan of a code, the employee's place | One photo is a `FileInput`: on a phone it offers the camera itself. A live picture, sound or the location: `device.ts` and the browser's own calls started by a button, with another way when the employee refuses (`AGENTS.md`, «Сеть фронта») |
| Files | `FileInput`: a field with the files inside and a button that chooses and adds them; each file uploaded at once with its percent, ✕ cancels it: `onFile(file, upload)` and `pachca.files.upload(api.<module>.upload, file, upload)`. No dragging: a file is chosen, not dropped The only field of a dialog (a file in an import dialog) hides its label with `hideLabel`: the title of the dialog names it, and `label` stays for a screen reader. |
| A control of your own | `Field` around it: the label, the hint and the error |

Choosing:

| What is chosen | Take |
| --- | --- |
| One of two to six short options, all visible: a view of the same data («Доска», «Таблица»; «Неделя», «Месяц» of a calendar) | `Segments`; more than six, `Segments` with `variant="chips"`. The period the numbers are counted for is a filter: a `Select` «За неделю» in the filter row |
| One of several, each with an explanation | `RadioGroup` |
| One of up to twenty, or of a long list with search | `Select`, with `searchable` for the long list |
| Several | `MultiSelect`; tags with their colours: options with `color` |
| An employee, several | `PeopleSelect`, `PeopleMultiSelect` |
| Yes or no in a form; a setting that acts at once | `Checkbox`; `Switch` |
| Which records a list shows | Filters go on the left of the `Toolbar` (its children, not `actions`). One filter with a few options: `Segments` with `hideLabel`; twenty options and more: a `Select`. Two filters or more, or any dropdown among them: all of them dropdowns (`Select`, `MultiSelect`, `PeopleSelect`, the period «За неделю» too); `Toolbar` warns when `Segments` stand next to a dropdown. «Mine or all» and any other yes-or-no: a `Switch` («Только мои») after them. A number of records next to an option is only the `count` of a `Segments` option; the label of a `Select`, `MultiSelect` or `Switch` carries no number: «Только на согласовании», not «Только на согласовании · 2». The right, `actions`, only switches the view of the same data. For a lone `Segments`: never bare on the screen, several at once with `multiple`, more than six options `variant="chips"`; a row of filters above a table: `Select` (with `searchable` for a long list), `MultiSelect` or `PeopleSelect` inside `Toolbar`, where they become filters by themselves |
| Several of a few short options in one row (days of the week), at least one | `Segments` with `multiple`, always drawn as chips, a check on the chosen ones |
| On or off with an icon alone: notifications, pin | `Switch` with `icon` |
| Related buttons as one block: an action with its menu arrow, «Назад» and «Вперёд» | `ButtonGroup` |
| A search over the list | `SearchInput`, in the header: as `search` of `Page`, or `<SearchInput head />` on the screen of one section, drawn in the app's header between the tabs and the buttons. Never as a bare row on the grey background or in a `Toolbar`, a `Toolbar` inside a `Card` included; straight inside a `Card` it may stand. Under `Tabs` (`search` of `Tabs`) only in a `Sheet` |

A filter in a `Toolbar` is as wide as its text up to 256 pixels, its list as wide as the longest option. A `Select` filter stays muted while its first option is chosen: put «Все» or the default order first. Chips go straight into `Toolbar`: they wrap in their place and the buttons stay in the first row; in a narrow window they become one row that scrolls sideways by themselves. A `Segments` option takes an icon or a 20-pixel `Avatar` in `start` and a `count`; there is no single on-off button, that is a `Switch`. A `ButtonGroup` of only `IconButton` is a bordered card. A search is up to 360 pixels in a wide header and the whole width of a narrow row or a column. Chosen chips of a multiple choice carry a check mark on the left: it tells the employee that several can be chosen.

Feedback:

| What happened | Take |
| --- | --- |
| An action went through | `toast`; its `tone` `success`, `error`, `info` or `help` sets the icon. A refusal the components show themselves |
| A step that cannot be undone: deleting | `confirm` with `danger` |
| What waits for attention in a section: a call without an answer, a request to swap, a record waiting for a decision | `Notifications` last in `actions` of the header, at its right edge: a bell with a dot when there is something new opens the list, an item opens its record. A screen with a filter row holds only the header, the filter row and its content (calendar, table, board, list): no `Banner` above or under the filter row |
| Something that stays on the screen: a limit, a warning | `Banner`: looks like a calendar event, the tone fill, the text and the tone icon in its colour; `icon` your own, `icon={false}` none |
| No records yet | `Empty` that says what to do first, with its action |
| Loading | `rows?.value` into the component as it is, `undefined` included; the panel of a record shows `Loading` inside; own markup `Skeleton`, inline `Spinner` |
| A query was refused, the screen failed | `ErrorScreen`: `if (rows && rows.isErr()) return …` with `rows.error` after the hooks, and in `defaultErrorComponent` of the router for a failure of the code; the text of a refusal in own markup: `errorText` |

Navigation and actions:

| The task | Take |
| --- | --- |
| Two to five sections, each with its address | `NavTabs` with `items` in `tabs` of the root `Page` |
| Several lists inside one screen, no address of their own | `Segments` on the left of a `Toolbar`, the first row of the screen («Ждут решения», «Решённые»): an app has one row of tabs, in its header. `Tabs` only where there are no section tabs above: in a `Sheet`, or on a screen without `NavTabs` |
| A long list of sections with groups: settings, a directory | `Sidebar`, a side menu of sections; a rare group folds: `collapsible`, closed at first with `defaultOpen: false` |
| Where the employee is, deep inside | `Breadcrumb`. One step back from a screen under a section is `back` of its own `Page`: the arrow and the title take the app's header in place of the tabs |
| The main action | `Button` with `variant="primary"`, one per screen |
| An action of a row or a record | `IconButton` with `label`, several in `<Menu label="Действия с заявкой" items={[…]} />`, which draws its «…» button itself, labelled groups in it: `{ group }` |
| A link or deleting at the bottom of a record or settings | `footer` of its `Card`: rows of `<Button icon="trash" danger>`, there a button is a row across the width by itself, while a record in a `Sheet` is deleted from the last `danger` item of its `Menu`; `danger` fills a button anywhere else red |
| A small panel at a button: options of a view | `Popover` |
| Commands found by a word | `Command`, opened by a button too |
| A hint, the right click, a card on hover, a key | `Tooltip`, `ContextMenu`, `HoverCard`, `Kbd`: additions only, see «The sidebar and the phone» |

Numbers:

| The screen shows | Take |
| --- | --- |
| Key figures on top of a summary | `Grid` of small `Stat`, neighbours with different mini charts so they do not blend: `trend` (a line) or `bars` (columns by day), under the number or beside it with `chartPlace="side"` for a lower card, `progress` (a bar or ticks, `tone="red"` for the bad), `parts` (a whole split: a ring beside the number with the parts under it, `partsAs="bar"` one split bar), `goal` (a ring or a `half` gauge with the percent of a plan), `people` (avatars beside the number). `value={undefined}` is loading: placeholders stand where the number and the chart will be. One chart per `Stat`, picked by what the number means; no icon at the label. One grid for all kinds: numbers, chart bottoms and last rows line up in a row of cards. Below it big `Card` charts: created and closed as two lines by day, the load per employee as horizontal `stacked` bars with an `Avatar` of 20 in `start` |
| Values by months, departments, statuses | `BarChart`: `stacked` splits a bar, `orientation="horizontal"` for long labels, there `start` puts an `Avatar` or an icon before the label |
| How a value changed over time | `LineChart`; the previous period or a plan as a second series with `dashed: true`, the same tone |
| When and who is busiest: days by hours, people by days | `Heatmap`: a cell per row and column, the more the darker; an employee in a row of any chart comes with an `Avatar` of 20 in `start` (`BarChart`, `Heatmap`) |
| Parts of a whole | `DonutChart` with the sum in the centre, it folds small parts into «Другое» itself; `PieChart` without the sum |
| How much of a whole is done, a ring per indicator | `RadialChart`; a bar with a label: `Progress`; `segments` draws a tick per person or step; `tone="red"` when the filled part is bad (overdue), `green` when it is good |
| Several indicators of one or a few objects on common axes; a small line next to a number in a table row | `RadarChart`; `Sparkline` |

A chart draws its legend, tooltip, loading and the table for a screen reader itself: no chart library and no table of your own for it. The query returns the sums of a period, not all records.

Feeds and assistants:

| The screen shows | Take |
| --- | --- |
| A feed: a chat with an assistant, comments on a record, a log of calls | `Message` rows and `MessageDivider` dates inside `MessageList`, or in a `Card` when there is no scroll. The text is written in a `MessageInput` under the feed: the send button is inside it, never a `Textarea` with a separate «Отправить»; under the comments of a record it is `compact` with the author's `Avatar` in `start` |
| An assistant's answer that types letter by letter; the progress of its work or of a long operation | `Bubble`; `ActivityLog` |
| Questions with options that clarify a task | `Questionnaire` |
| A file in a message or in the reply field | `Attachment`, several in a `Row` |
| Pictures of a message | `Gallery`: one picture at its size, several in a grid, a click opens it large |
| A file opened large: a picture, video, audio, HTML, Markdown, code | `Lightbox`: by the extension of `name`, others only download (PDF: see `AGENTS.md`) |
| Text as Pachca shows it, written by employees | `Markdown`: HTML in it stays text |

Messages go adjacent, with no `Stack` gap between them; a bot's message has `bot`, a failed one `state="failed"` with `onRetry` and `onDelete` in its menu. Files in a `Row` go with a gap of 8 in a message and 4 in the reply field. The type of a file sets the icon and the colour of its tile: do not override `icon` or `color`; a picture or a video fills the tile with its `thumbnail`.

Values:

| The value | Take |
| --- | --- |
| The status of a record | `Badge` with `tone`: waiting `yellow`, in progress `blue`, done `green`, refused `red`; `size="md"` only next to a large heading; `icon` before the text when it carries the meaning: `clock` at a deadline |
| A tag or a category from the data, with its colour | `Tag`: a dot and a name, Pachca's tag colours are listed in its `color` |
| How many new or waiting | `Counter`; unread or a state in a row: `Dot`, with a label in `children` («В сети») |
| An employee | `Person` with `presence` (the dot «в сети») and `status` (an emoji, its title in a hint); a picture alone `Avatar`, several `AvatarGroup`; contacts by a tap or hover: `PersonCard` around `Person` or `Avatar`; `Avatar` with `icon` and `tone` is a tinted icon tile: `start` of a `SettingsRow` |
| The mark of a section or a category | `EmojiIcon`, `Icon` by name |

A badge has no colour of its own: a coloured category is always a `Tag`. The tags of a `PersonCard` may carry colours from the data (`{ name, color }`) and go in one row with «+N» for the rest, its actions are buttons of the regular size.

Nothing fits (notes on a board, a seat map): own markup next to the components, [look.md](references/look.md#own-markup). A second component library brings its own look into the app: take Pachca's components.

## A screen from components

1. Every app has a header, the top row of its root `Page`: the section tabs, a `title` with its back arrow, the search and the buttons all have their place there, it stays put while the screen scrolls and shares its row with Pachca's button in the corner. An app of one screen has it too: a `title` or the search, and the buttons. The header is a default like Pachca's look itself: leave it out when the app is not a work tool (a game, a full-screen canvas: [The look](#the-look)) or the person wants a screen without one. A work screen without a header starts with a row (`Toolbar`, `Heading`, `Tabs`, the head of a calendar), and that row stands next to Pachca's button instead. With sections it is one `Page` with `NavTabs` in the root of the router. Each section has its address, `/` redirects to the first one, a record lives under its section (`/items/$id`). The app has one header: no second row of tabs and no second head under it. On a computer Pachca draws no header over the app, only one button with the app's icon in the corner; only the mobile apps show the app's name above it. No heading with the app's name: a `title` names a section or a record.
2. One `Button variant="primary"` per screen, in `actions` of the header (`Page`), next to the search of the section (`search`, or `<SearchInput head />` under shared tabs). A header holds only a `Button` with a word, its icon by `icon` or `narrowIcon`; no bare `IconButton` and no «…» there: an icon may go without a word, as a `Button` with `icon` does in a narrow header, but always inside the bordered button. A rare action of the screen is a plain `Button` («Этапы»), several go into a `Menu` with `trigger={<Button>Ещё</Button>}`. The `Toolbar` under it keeps `count` and everything that filters the data on its left (`Select`, `Switch` «Только мои», `Segments` and chips of which records); its right, `actions`, holds only a switch of how the same data is shown: `Segments` «Доска / Таблица», «Неделя / Месяц». `count` says the number as people say it, «24 заявки»: `plural` of `@pachca/app-react/ui` picks the form, `plural(rows.length, "заявка", "заявки", "заявок")`; only a screen without a header puts the button into its `actions`. On a screen of `Calendar` the button goes into `actions` of the calendar, unless the other sections need it too: then it stays in the header; filters that the screen needs stay in a `Toolbar` above it. Buttons in a `SettingsRow` and in `actions` of a `Card` are of the regular size, in a row of a `List` or a `Table` and in a `Banner` they are small by themselves: set no sizes. Several text settings of one record are one `Form` in a `Card` with one «Сохранить», not a button next to each field.
3. Four states: loading (the `undefined` of `useQuery` goes into `List`, `Table`, `Board`, a chart or a calendar as it is, the panel of a record shows `<Loading />` inside), empty (`Empty` with the first action), error (return `<ErrorScreen error={result.error} />` for `result.isErr()`, the tabs stay), data. Where a role decides, a fifth: `Empty` with `icon="lock"`.
4. A record opens in a `Sheet` over its list and has no screen of its own. Settings (the stages of a board, kinds of requests, rules) are not a record: they open in a `FormDialog` titled «Настройки» from a «Настройки» button of the header with a settings icon; settings of an entity with its own members (duty teams) are a screen under the section instead, `<Page width="narrow" title="Настройки" back>` with a `Card` per part and `List` rows (name, members by name, `AvatarGroup` and a `Menu` «Редактировать», «Удалить» at the end), the name and the members edited in one `FormDialog` with `Input` and `PeopleMultiSelect`; obvious behaviour (a reminder the day before) is always on rather than a switch, and a hint under a field only says what would not be clear without it; a list of them is edited in its rows as the variants of a poll: `ListInput` with `addLabel` («Добавить этап») and `colors`; saved items come `fixed` (their text and colour shown, moved and removed but not edited), a new row gets the colour picker and the name field; one «Сохранить»: `src/screens/Stages.tsx` of `docs-purchases`. Never a dialog over a dialog. The hint under the list says only what limits it («Максимум 20 этапов»). A `Sheet` belongs to a record alone. When the bot links to it, the panel gets an address inside the section: a route `$id` with `getParentRoute: () => items` and an `<Outlet />` in the list, so the link opens the list with the panel over it. A screen under a section is for what people work in: settings of one type, a long form, a poll, a board. It takes the app's header: `<Page width="narrow" title="Отпуск" back={<Link to="/settings" />} actions={…}>` inside the root `Page` puts the back arrow, the title and the buttons in place of the tabs, and the tabs return when the employee leaves. A `Card` has no back arrow. One rare action is an `IconButton` in `actions`, several go into a `Menu`, a link or deleting goes into the `footer` of the `Card` of settings; a record in a `Sheet` is deleted from its `Menu`.
5. A table row is one line: a person is `Person size={20}` without `description`, a second value gets its own column, a number of a `Progress` stands beside the bar, not above it. Cards with a button row at the bottom (`footer`) only where they have one height or stand one under another; in a grid of different heights use a `List` with the button on the right. A due date on a board card is text in `meta` after the number or the sum: «#142 · до 25 дек.», «сегодня», an overdue one `tone="red"`; not a badge above the title, it gets lost among the badges there. A word and an icon name what the action really does: an export to CSV is «Экспорт» with `file-output`, not «Скачать» with `download`; calling the duty through the bot is `concierge-bell`, not a phone. A history of one or two entries (swaps of a duty) is a block without a tab that disappears when empty; a handover is drawn «avatar → avatar».
6. A handler returns the promise of the call: `onClick={() => remove({ id })}`. The button shows it is busy, a refusal comes as a toast, in a form as a line above the button. No `try`/`catch` and no busy flag of your own.
7. A window is open while it is drawn: `{adding && <NewRequest onClose={() => setAdding(false)} />}`. Deleting asks `confirm` first.
8. The gaps come with `Page`, `Card`, `Stack` and `Row`: no margins of your own.

The blocks keep all of this. Before you write a screen, find its block in [screens.md](references/screens.md) and read its file: copy it, put in your fields and texts.

## The width of a screen

| The screen shows | Width | `Page` |
| --- | --- | --- |
| Many records: a table, a list, a board, a catalog of cards, a calendar, a feed | The whole window, with 20-pixel page gutters | Nothing to set: `width` is `full` by default |
| Settings, a form on a screen of its own | A centred column of cards up to 800 pixels | The screen wraps itself in a nested `<Page width="narrow">` |

- `width` of `Page` is `full` or `narrow`, and `full` is the default, so the root `Page` and every list screen set nothing.
- Records fill the width: more columns of a table fit before it scrolls sideways, a board shows more columns, a catalog more cards in a row (`Grid` of `Card`, cards from about 300 pixels: `min={300}`; three cards and more keep their width and leave the rest of a row empty, as the bot catalog does).
- Settings and a form keep a column no wider than 800 pixels: a line of text stays readable and the fields do not stretch. The nested `<Page width="narrow">` narrows the column only, the tabs and the buttons stay with the shared `Page`.
- In the sidebar and on a phone both take the whole width. The page keeps its 20-pixel gutters and gaps; only a `Grid` closes its gap to 12 below 512 pixels.

## The first screen

- It answers the question colleagues come with, without a click: who is on duty today, what waits for me, where my request is.
- One main action, worded as a verb or a noun: «Подать заявку», «Заявка». Filters on the left of it.
- A form asks only what the app cannot know: the author and the time come by themselves.
- Different roles see the same screen with fewer actions. Settings live on their own screen. The server checks anyway.
- A colour carries one meaning everywhere: the tones of `Badge` above. Texts as in Pachca: short, no ids or codes, an error says what happened and what to do next.

## The sidebar and the phone

The same code opens in three places:

| Where | Width | Input |
| --- | --- | --- |
| The main window of Pachca on a computer | All the room right of Pachca's menu | Mouse, keyboard, hover |
| The sidebar of Pachca next to a chat | About 350 pixels | Mouse, keyboard, hover |
| The Pachca app for iOS and Android, a web view | The whole screen, about 360–430 pixels | Touch only, a virtual keyboard over the bottom of the screen |

Make it work at 350 pixels first: what holds in the sidebar holds on a phone. Inside `Page` the components rebuild themselves:

- The header of `Page`: the search takes its own row across the width, except in a header of only the search and buttons, without `title` and tabs: it stays one row. The search always reads «Поиск…»: leave its `placeholder` out and name what is searched in `ariaLabel`. In a narrow header (700 pixels and narrower) buttons with `narrowIcon` and no `icon` become icons under a `title` (a button with `icon` keeps its label); without `title` every button does when each has an icon (`icon` or `narrowIcon`), otherwise the buttons keep their labels and go to a row under the tabs when there is no room beside them. Next to a title the sidebar has room for two buttons with `narrowIcon`: the rest goes into a `Menu` with `trigger={<Button>Ещё</Button>}`. An icon in a header always sits in a button with a border and shadow: no bare `IconButton` and no «…» there, `Page` names such an icon in a warning. What does not fit in the header `Page` names in a warning, and `preview --shots` in a `!` note.
- `Toolbar`: the filters wrap and stay on the left, `count` («46 участников») takes its own row. A view switch (`Segments` «Доска / Таблица»), button or `Menu` in `actions` stays on the right in the first row, beside `count`; several go to a row of their own. The first `Toolbar` of a screen stays on top while it scrolls. The search of a section (`SearchInput head`) takes a row of its own under the tabs of the header.
- `Segments` on the common grey track never wraps: one row that scrolls sideways when the options do not fit. Chips are left to wrap, without `wrap={false}`, and in a `Toolbar` turn into one such row by themselves, so the pinned filter row does not take half of the screen; the columns of `Board` scroll sideways.
- `Button`, `ButtonGroup`: a label wider than its column ends in «…», a `link` button wraps. A `ButtonGroup` of three text buttons cuts every label at 350 pixels: keep two parts, or separate buttons in a `Row`, which wraps.
- `Row`: parts wrap. An `Input` with text at both ends or with a button inside keeps at least 240 pixels and goes to the next line rather than shrink: on a phone give it its own line.
- `SettingsRow`: a button goes under the text by itself, at the left, so all the rows of a card read alike; a `Switch` stays on the right, a `Select` while it fits.
- `ListItem`: a list of things to do has a `Checkbox` in `start` and `done` on the row, which strikes the title through; the sum goes under the description; the buttons of `end` stay on the right and drop to a line of their own only when the text would keep less than 120 pixels.
- `Table`: scrolls sideways inside itself, columns with `hideWhenNarrow` hide: keep the first column and the status. The selection checkboxes always sit in the first column, which then stays in a narrow table too.
- `Calendar`: from 512 pixels of the container down one day, a list by days titled «Сегодня», «Завтра» or the weekday, the names above the bars. A `Button` in their `actions` with an `icon` (or `narrowIcon`) becomes an icon button instead of wrapping its text. On touch an hour of the week view is 64 pixels, and without `onOpen` a tap on an event opens a panel with its whole title and time.
- Charts: from 512 pixels down the legend of a ring goes under it, the label of a horizontal bar over the bar.
- `Steps`, `Grid`: a column (steps go into a row only above 700 pixels); fewer columns, the gap 12.
- `Breadcrumb`, `Sidebar`: the last two levels, links 44 pixels tall under a finger; the menu folds under a button with the current section from 700 pixels of the container down, its rows are 44 pixels on touch.
- `Dialog`, `FormDialog`, `confirm`, `Command`: below 720 pixels they fill the screen and slide in from the right. On a computer the header of the window shares the row of Pachca's button in the corner like the header of a screen and closes with a back arrow on the left, no cross of its own; on a phone, where Pachca draws no button, a cross on the right. `Command` the same (the arrow left of its search); on touch its rows are 44 pixels high and it has no shortcut keys. `Sheet` and `Drawer` take the whole width; `Drawer` closes with a cross, its buttons stack across the width.
- `MessageList`: with a number on a phone no higher than 70% of the screen, and at its edge a finger scrolls the screen; `height="fill"` takes the rest of the screen for a chat screen.
- `toast`: bottom right, sized to its text, 24 pixels from the edges, on a phone too. A finger dismisses it by swiping right or down.

On touch they already have targets of at least 44 pixels, pressed feedback without a hover that sticks, the same text sizes as on desktop, a first tap on a chart or a free slot that shows it and a second that presses. What they cannot give is what a phone does not have:

| Never rely on | Missing on a phone | Instead |
| --- | --- | --- |
| `Tooltip`, the hint of `IconButton`, the name on `Avatar` and `AvatarGroup`, `HoverCard` | Hover | The meaning on the screen: a label, a `Person`, a `PersonCard`, which opens by a tap |
| `ContextMenu` | The right click, a long press on some phones | The same items in a `Menu` or as buttons |
| Dragging: a card of `Board` by the mouse, own drag | Drag | A button or a `Menu` item; `Board` moves a card from its menu |
| A shortcut: `Kbd`, `Command` opened by a key | The keyboard | A visible button that does the same: `Command` always has a button that opens it, the key only adds to it |
| An action only in a `toast` | Time: it hides by itself and a finger swipes it away | The action on the screen too |

Own markup: nothing fixed wider than 350 pixels, the wide layout added by `@container` or `@media (min-width: …)`. On a computer Pachca draws its button with the app's icon over the top right corner, the mobile apps do not: [look.md](references/look.md#pachcas-corner).

Check it: `npx pachca-app preview --shots --view panel,phone` until exit 0, then the PNGs. After the upload the person opens it in the sidebar (**Открыть в боковой панели** in the menu of Pachca's button with the app's icon in its top right corner) and on the phone: they send the link from the `web` line to themselves in a direct message in Pachca and tap it. Snapshots show the layout, the phone shows the real web view.

## The look

Pachca's design system is the default, and the one to recommend: the app looks like a part of Pachca, the apps of a workspace look alike, the components take the workspace colour by themselves, as Pachca around the app does, and there is nothing to do. The person may want their own style: the same components take five values, a font file and a logo, and the screens stay as they are. All of this is a default for a work tool (requests, a register, a board, a calendar, a dashboard, settings), not a rule for every app. Read the task first: a game, a drawing or music toy, a quiz show, a greeting, anything whose point is its own picture gets an interface of its own from the first version, without the question and without Pachca's header, cards and tabs around it. The person expects a game to look like a game: [look.md](references/look.md#an-interface-of-its-own).

- The question is one line of the first answer (step 2 of `pachca-apps`). No answer means Pachca's design system. Write the answer into «Заметки этого приложения» of `AGENTS.md`.
- The workspace colour: the components and the `--pachca-*` colours follow it before the first frame and on the fly. Never set `--pachca-primary` without a request: the components would part from the colour of Pachca around them. Own markup takes the main colour by its variable, not by `#…`. `npx pachca-app preview --shots --space-color 155,0.15,0.56` shoots the screens in a workspace colour (the hue, the saturation and the lightness of the workspace settings).
- Their own style, an interface of its own, a logo, one theme only, a font and pictures, own markup and the way back: [look.md](references/look.md).

## Check the look

`npx pachca-app preview --shots` builds the screens with the answers of `preview.ts` and shoots each shot in four views. A widget of a message from `widgets` of `preview.ts` is shot as `widget`, `widget-dark` (380 pixels) and `widget-narrow` (260): the last block must be whole, else raise `height` to the number the report names. Nothing runs and nothing reaches Pachca.

| View | What it is | Look at |
| --- | --- | --- |
| `panel`, `panel-dark` | The sidebar, 350 pixels, both themes | Cut labels, the corner of Pachca's button, own colours in the dark theme |
| `phone` | A phone, 390 pixels, touch instead of a mouse | Nothing wider than the screen, every action within a tap, forms and windows |
| `window` | The main window, 1100 pixels | The width rule above, empty space, the main button |

`--view all` adds `phone-dark` and `window-dark`, `--tall` shoots a long screen whole, a shot name or an address narrows the run. Read the report first: fix every `✖` (wider than the screen, beyond the edge, under Pachca's button, an error on the page, a query without a sample), weigh every `!` (scrolls sideways inside, cut with «…», more below). Every run rewrites `.preview` with its own views, so make the last run without `--view`, then open the PNGs of the screens you changed, at least `panel` and `phone`. Samples that break a layout (a long surname first, an empty field, zero records, several months) belong in `preview.ts`: step 6 of `pachca-apps`. `npx pachca-app preview` left running shows the sidebar, the phone and the window side by side to the person.

## Before showing

Read the screens by code, then by snapshots:

- Screens import from `@pachca/app-react/ui` only. No `src/ui` folder, no `src/errors.ts`, no rule on a tag (`button`, `a`, `input`, `main`) in `src/styles.css`, whose first line stays `@import "@pachca/app-react/ui.css";`.
- Every screen has its four states, the width of the table above, one main button.
- Icon buttons are `IconButton` with `label`. A list or a table that grows is read in parts: `hasMore` and `onLoadMore`, `LoadMore` after a grid of cards. `List` and `Table` keep their rows while `useQuery` with the new `limit` loads, so pass `rows?.value` as it is; a grid before `LoadMore` is drawn by the screen, which keeps the previous part through `shown` (the `LoadMore` example of the docs).
- Nothing the employee needs lives only in a `Tooltip`, a hint, a hover, a right click, a drag or a shortcut.
- Own markup only where no component fits, with own classes and colours by `--pachca-*`.

## Pitfalls

- A nested `Page` with `tabs` or `actions` and no `title` draws a second header under the first; with a `title` it takes the app's header, which is what a screen of settings or a long form does. The tabs live in the root `Page`, a screen of its own width is only `<Page width="narrow">`.
- A `<dialog>` of your own with fields from the components inside: their popups cannot be clicked there. Take `Dialog` or `FormDialog`.
- A colour as a single hex stays the same in the dark theme: write it as `light-dark(light, dark)`.
- A rule on a tag repaints the components too: give own markup its own classes.
- A chart library, an icon set or a second design system brings another look: everything is already in `@pachca/app-react/ui`. Browser `alert`, `confirm` and `prompt` do not open in Pachca's frame: use `confirm` of the components and `FormDialog`.

## Read more

- [references/screens.md](references/screens.md): which block of the package a screen starts from (shell, side menu, list, filter row, table, board, record, panel, form, dashboard, charts, calendars, settings, chat, states) and how data gets in: the router, statuses, a list read in parts, a form with a file, a record, a table
- [references/record.md](references/record.md): a record edited in the `Sheet` it was opened in (view, the form, one save button, unsaved changes) and comments under a record with `MessageInput`
- [references/look.md](references/look.md): Pachca's design system, the person's own style or an interface of its own (a game, a full-screen canvas), a logo, fonts and pictures, own markup and Pachca's corner, back to Pachca's look
- <https://dev.pachca.com/guides/apps/sizes.md>: sizes, Pachca's corner, «Экран на телефоне»; <https://dev.pachca.com/guides/apps/styles.md>: the theme, the workspace colour, own style; <https://dev.pachca.com/guides/apps/interface.md>: the router, links, what the frame allows; <https://dev.pachca.com/guides/apps/preview.md>: shots and the report
- The app itself, from a request to colleagues → `pachca-apps`
