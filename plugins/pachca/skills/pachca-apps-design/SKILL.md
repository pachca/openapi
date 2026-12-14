---
name: pachca-apps-design
description: 'Дизайн экранов приложений Пачки: какой компонент взять под задачу, как сложить экран, ширина экрана, сайдбар рядом с чатом, телефон и касание, дизайн-система Пачки и цвет пространства или свой стиль (цвета, шрифт, логотип), своя вёрстка рядом с компонентами, проверка снимками. Когда: «какой компонент взять для экрана приложения», «список или таблица в приложении», «сделай экран удобным на телефоне», «в сайдбаре всё съезжает», «в цветах нашей компании, не в стиле Пачки», «добавь наш логотип и шрифт», «поменяй вид приложения», «верни как в Пачке», «переведи приложение на компоненты», "which component for a Pachca app", "a custom theme for the Pachca app", "make the Pachca app look like our brand", "the Pachca app breaks on a phone". Not for: whether it is an app, the first answer, schema, functions, rights, the bot, the copy, consent, access, later changes of data, functions or rights, refusals → pachca-apps; a report or slides to read once → pachca-reports.'
---

# Screens and the look of a Pachca app

Every screen of a Pachca app is made of the components of `@pachca/app-react/ui`, Pachca's design system. They look like Pachca in both themes and take the workspace colour, rebuild themselves in the 350-pixel sidebar next to a chat and on a phone, take touch, the keyboard and a screen reader, and draw loading, a busy button and a refusal. This skill decides which component takes which job, how a screen is put together, how wide it is, what changes in the sidebar and on a phone, and how the look changes. The app itself (is it an app, the schema, functions, rights, the bot, the copy, the upload) is `pachca-apps`: this skill is its step 4 and the look line of its step 2.

| What you need to know                                      | Where it is                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Props of a component, all its values                       | «Вид и тема» in `AGENTS.md` and `node_modules/@pachca/app-react/dist/ui/<Name>.d.ts` of the app folder |
| Whole parts of a screen to start from, how data gets in    | [screens.md](references/screens.md): which block, then its file in `dist/blocks` of the same package   |
| A record edited in its panel, comments under it, a chat    | [record.md](references/record.md)                                                                      |
| The person's own style, a logo, own markup, an old app     | [look.md](references/look.md)                                                                          |
| The frame: themes, the sidebar, the phone, Pachca's corner | <https://dev.pachca.com/guides/apps/interface.md>                                                      |
| Shots and their report                                     | <https://dev.pachca.com/guides/apps/preview.md>                                                        |

The props and the blocks match the SDK installed in the folder; <https://dev.pachca.com/guides/apps/components.md> lists every component in one table, and <https://dev.pachca.com/guides/apps/blocks.md> shows the same blocks with shots and their code.

Speak to the person of what colleagues see and do: «список заявок с фильтром по статусу», «окно с формой», not of components.

## When to use

- A screen is built or changed: which component, the layout, the width, the first screen.
- The look: Pachca's design system or the team's colours, font and logo, «верни как в Пачке».
- A screen breaks in the sidebar or on a phone: a cut label, a page that scrolls sideways, a lost button, something that works only by hover.
- An app made before the components moves to them.

## Which component

Choose by the shape of the task, not by its topic. The props: `AGENTS.md` and the pages above.

Many records:

| The screen shows                                                                      | Take                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Records one under another: a title, a status, a person, a sum; a row opens a record   | `List` of `ListItem`. The sidebar and a phone read it best                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Many fields to compare, sort or select several                                        | `Table`. From four or five fields, or when people compare columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Records that move through steps, the column is their status                           | `Board` of `BoardCard`, a comment on a card in its `note`. When the status is only a fact, a `List` with a `Segments` reads better                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Cards of one size: a catalog, projects, people                                        | `Grid` of `Card`; a short row of them in a band, news or screenshots: `Carousel`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A vote, a choice of a date, a quiz question                                           | `Poll`: the share fills the row of an option, on the right who chose and the percent; `multiple` or `confirm` (the vote is final) send by a button, a picture sits in the row, `onAdd` lets people add options                                                                                                                                                                                                                                                                                                                                                                          |
| The author types a list of answers to choose from                                     | `AnswersInput`: one bordered list: add, remove, reorder, a picture per option, mark the right one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| The result of a vote on its card in a list, a ranking in a summary                    | `BarList`: a name, a share and a thin bar per row; a row without a `value` is a circle: results are still hidden. `tone="blue"` with `icon="check"` is the employee's own option, `green` with `circle-check` the right answer, `yellow` with `trophy` the winner                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A shared canvas people arrange by hand: a brainstorm with votes, a retro, a flowchart | `Whiteboard`, alone on its `Page`: stickers with authors, text, shapes, straight and elbow arrows, tables, pictures (with `onUpload`), drawing, sections, emoji stamps as votes; `items` are table rows, `onChange` comes once per action and `applyWhiteboardChanges` gives the list for `withOptimisticUpdate`; `whiteboardVotes` counts the stamps on each sticker; `comments` and `onComment` turn on comment threads pinned to a place of the board (the pin, the thread and its reply field are drawn by the component, a read-only board can be commented too); `WhiteboardPreview` on the card of a board in a list; `WhiteboardTemplateInput` picks a template in the form of a new board and `copyWhiteboardItems` gives its items new keys. The whole app: `docs-whiteboard` |
| Events by days: releases, deadlines, meetings                                         | `Calendar`; `calendarRange` gives the days to load                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Bookings by the hour: a room, a car                                                   | `Calendar view="week"`, a `Segments` of rooms above it, a free slot opens the form, a booking opens in `Sheet`; `weekStart` gives the Monday for the query of a week                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Who is when: vacations, duty, trips, a row per employee                               | `Calendar` with `rows`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A list or a table that goes on                                                        | `hasMore` and `onLoadMore` of `List` or `Table`: the next part loads by itself on scroll when nothing follows it, `more="button"` («Показать ещё») when blocks or buttons follow; numbered pages when people jump to «страница 7»: `Pagination`; after a grid of cards: `LoadMore`                                                                                                                                                                                                                                                                                                      |

One record:

| The screen shows                                                                                        | Take                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A record at its own address, opened by a link from a list or from the bot                               | A screen under its section (`/items/$id`): `Card` with `Facts`, a long text in `ExpandableText` of `Markdown`                                                                                                                                          |
| Who approved and who is next, the stages of a process                                                   | `Steps` in the card of the record                                                                                                                                                                                                                      |
| A record with a summary beside it: turnout, participants, the terms, a live preview of a form           | `Split` in a full-width `Page`: the main column and `aside` 320 on the right, `footer` under both; in a narrow window `aside` goes under the main column, above it (`narrow="above"`) or hides (`narrow="hidden"`)                                     |
| Details one looks at and closes, back in the same place: a card of a board, a row of a table, a booking | `Sheet`, never a `Dialog`: a `Dialog` is for a form or a question. What goes in it: below                                                                                                                                                              |
| A short choice from the bottom, filters on a phone                                                      | `Drawer`                                                                                                                                                                                                                                               |
| Settings                                                                                                | `Card` of `SettingsRow`: a `Switch`, a `Select` or a button sit on the right, a `Textarea`, `CopyField`, `Checkbox`es go under the text by themselves; `start` takes an `Avatar` for the header row. Rare ones in `Collapsible`, groups in `Accordion` |
| Parts of a screen                                                                                       | `Heading` over a part, `Text` for a paragraph, `Stack` and `Row` for own groups, `Divider` between parts                                                                                                                                               |
| A value to copy: an address, a key, a link                                                              | `CopyField`, a button alone `CopyButton`; code the app shows: `CodeBlock`                                                                                                                                                                              |

The panel of a record, from the top:

1. `title` says what it is («Заявка»), `description` its number or date.
2. The name of the record in the first `Heading`, with `below` and `actions`: one main button (its chat or «Редактировать») and a `Menu` of the rest behind `IconButton size={36}`. A record with a face or a picture: `media` with an `Avatar` and `description`, everything centred.
3. A description if it has one, then `Facts`: an `icon` for a short value (a sum, a date, a status), none for a long text, a person, a picture or tags. `Divider` between groups of them.
4. Members and other lists under `Tabs`, which stay on top directly in the `Sheet`: the search is `Tabs search` with `SearchInput filter`, the rows are a `List plain`.

The buttons of a panel stand in three places, and there is no fourth. Under the name, in `actions` of its `Heading below`: what the employee came to do, one button or two for a decision («Согласовать», «Отклонить»), the rest behind the `Menu` next to them. In the header, `headerActions`: rare actions as icons, one an `IconButton`, several a `Menu` behind `IconButton icon="ellipsis"`. Under the fields on the left: the button of a form, `Form` puts it there itself in a `Sheet`. A row of buttons at the bottom right belongs to a `Dialog` only; `footer` of a `Sheet` holds one thing, the deleting or link row of the table above. Editing stays in the same `Sheet`: `onBack` and `Form inline` with `disabled={!form.changed}`. A name that can outgrow one line is a `Textarea` with `rows={1}`.

`CopyButton` as an icon turns into a check and confirms with a toast, the labelled one (`variant="button"`) can be `wide` under a description in a card or a dialog, `copiedLabel` changes its «Скопировано». `CodeBlock` colours code in Pachca's colours and guesses the language without `language`; it scrolls long lines sideways and has a «Переносить строки» button: do not pre-wrap them.

Input:

| The task                                                          | Take                                                                                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new record or an edit                                           | `FormDialog`: it shows a refusal above its button and closes itself after success                                                                                                                   |
| A form that stays on the screen: settings, a comment above a list | `Form` in a `Card`; a long form that is the whole screen (create, edit): `Form` with `head` in a `Page` with `title` and `back`, the submit button stands in the head                               |
| The values of a form                                              | `useForm`, `{...form.field("title")}`, for a flag `{...form.check("ok")}`                                                                                                                           |
| Text, a number                                                    | `Input`, `Textarea`, `NumberInput` with `unit`, a code from an SMS `OtpInput`: `onComplete` checks it, a refusal shows under the cells, an accepted code turns green                                |
| A number within limits where the place on a scale matters         | `Slider`, from and to `RangeSlider`. An exact sum is a `NumberInput`                                                                                                                                |
| A date, a period, a time                                          | `DateInput` (days from `today` and `addDays`), `DateRangeInput`, `TimeInput`; an open month on the screen: `DateInput inline`; near dates (a booking) without the year arrows: `yearArrows={false}` |
| Files                                                             | `FileInput`; each file uploaded at once with its percent, ✕ cancels it: `onFile(file, upload)` and `pachca.files.upload(api.<module>.upload, file, upload)`                                         |
| A control of your own                                             | `Field` around it: the label, the hint and the error                                                                                                                                                |

Choosing:

| What is chosen                                                                    | Take                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One of two to six short options, all visible: a view, a period                    | `Segments`; more than six, `Segments` with `variant="chips"`                                                                                                                                                                                 |
| One of several, each with an explanation                                          | `RadioGroup`                                                                                                                                                                                                                                 |
| One of up to twenty                                                               | `Select`                                                                                                                                                                                                                                     |
| One of a long list, with search                                                   | `Select` with `searchable`                                                                                                                                                                                                                   |
| Several                                                                           | `MultiSelect`; tags with their colours: options with `color`                                                                                                                                                                                 |
| An employee, several                                                              | `PeopleSelect`, `PeopleMultiSelect`                                                                                                                                                                                                          |
| Yes or no in a form                                                               | `Checkbox`                                                                                                                                                                                                                                   |
| A setting that acts at once                                                       | `Switch`                                                                                                                                                                                                                                     |
| Which records a list shows                                                        | `Segments` with `hideLabel`, several at once with `multiple`, more than six options `variant="chips"`; a row of filters above a table: `Select` (with `searchable` for a long list), `MultiSelect` or `PeopleSelect` with `variant="filter"` |
| Several of a few short options in one row (days of the week), at least one        | `Segments` with `multiple`, always drawn as chips, a check on the chosen ones                                                                                                                                                                |
| On or off with an icon alone: notifications, pin                                  | `Switch` with `icon`                                                                                                                                                                                                                         |
| Related buttons as one block: an action with its menu arrow, «Назад» and «Вперёд» | `ButtonGroup`                                                                                                                                                                                                                                |
| A search over the list                                                            | `SearchInput`, in the header: as `search` of `Page`, or `<SearchInput head />` on the screen of one section, drawn in the app's header between the tabs and the buttons. Never as a bare row on the grey background or in a `Toolbar`; inside a `Card` it may stand |

A filter with `variant="filter"` is as wide as its text up to 256 pixels, its list as wide as the longest option. A `Select` filter stays muted while its first option is chosen: put «Все» or the default order first. Chips go straight into `Toolbar`: they wrap in their place and the buttons stay in the first row; in a narrow window they become one row that scrolls sideways by themselves. A `Segments` option takes an icon or a 20-pixel `Avatar` in `start` and a `count`; there is no single on-off button, that is a `Switch`. A `ButtonGroup` of only `IconButton` is a bordered card. A search is up to 360 pixels in a wide header and the whole width of a narrow row or a column. Chosen chips of a multiple choice carry a check mark on the left: it tells the employee that several can be chosen.

Feedback:

| What happened                                          | Take                                                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| An action went through                                 | `toast`; its `tone` `success`, `error`, `info` or `help` sets the icon. A refusal the components show themselves                            |
| A step that cannot be undone: deleting                 | `confirm` with `danger`                                                                                                                     |
| Something that stays on the screen: a limit, a warning | `Banner`                                                                                                                                    |
| No records yet                                         | `Empty` that says what to do first, with its action                                                                                         |
| Loading                                                | `undefined` into the component as it is; a screen of one record returns `Loading` as `<Loading />`; own markup `Skeleton`, inline `Spinner` |
| The screen failed                                      | `ErrorScreen` in `defaultErrorComponent` of the router; the text of a refusal in own markup: `errorText`                                    |

Navigation and actions:

| The task                                                   | Take                                                                                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Two to five sections, each with its address                | `NavTabs` with `items` in `tabs` of the root `Page`                                                                                                                                                                |
| Several lists inside one screen, no address of their own   | `Segments` as the first row of the screen («Ждут решения», «Решённые»): an app has one row of tabs, in its header. `Tabs` only where there are no section tabs above: in a `Sheet`, or on a screen without `NavTabs` |
| A long list of sections with groups: settings, a directory | `Sidebar`, a side menu of sections; a rare group folds: `collapsible`, closed at first with `defaultOpen: false`                                                                                                   |
| Where the employee is, deep inside                         | `Breadcrumb`. One step back to the list is `back` of the record's own `Page`: the arrow and the record's title take the app's header in place of the tabs                                                          |
| The main action                                            | `Button` with `variant="primary"`, one per screen                                                                                                                                                                  |
| An action of a row or a record                             | `IconButton` with `label`, several in `Menu` behind `IconButton icon="ellipsis"`, labelled groups in it: `{ group }`                                                                                               |
| A link or deleting at the bottom of a record or settings   | `footer` of its `Card`: rows of `<Button variant="ghost" icon="trash" danger>` across the width, the same row in `footer` of a record's `Sheet`. `ghost` is always full width; `danger` fills any other button red |
| A small panel at a button: options of a view               | `Popover`                                                                                                                                                                                                          |
| Commands found by a word                                   | `Command`, opened by a button too                                                                                                                                                                                  |
| A hint, the right click, a card on hover, a key            | `Tooltip`, `ContextMenu`, `HoverCard`, `Kbd`: additions only, see «The sidebar and the phone»                                                                                                                      |

Numbers:

| The screen shows                                          | Take                                                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Key figures on top of a summary                           | `Grid` of `Stat` with `trend`, below it a `Card` per chart                                                     |
| Values by months, departments, statuses                   | `BarChart`: `stacked` splits a bar, `orientation="horizontal"` for long labels                                 |
| How a value changed over time                             | `LineChart`                                                                                                    |
| Parts of a whole                                          | `DonutChart` with the sum in the centre, it folds small parts into «Другое» itself; `PieChart` without the sum |
| How much of a whole is done, a ring per indicator         | `RadialChart`; a bar with a label: `Progress`; `segments` draws a tick per person or step                      |
| Several indicators of one or a few objects on common axes | `RadarChart`                                                                                                   |
| A small line next to a number, in a table row             | `Sparkline`                                                                                                    |

A chart draws its legend, tooltip, loading and the table for a screen reader itself: no chart library and no table of your own for it. The query returns the sums of a period, not all records.

Feeds and assistants:

| The screen shows                                                       | Take                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A feed: a chat with an assistant, comments on a record, a log of calls | `Message` rows and `MessageDivider` dates inside `MessageList`, or in a `Card` when there is no scroll. The text is written in a `MessageInput` under the feed: the send button is inside it, never a `Textarea` with a separate «Отправить»; under the comments of a record it is `compact` with the author's `Avatar` in `start` |
| An assistant's answer that types letter by letter                      | `Bubble`                                                                                               |
| The progress of an assistant's work or of a long operation             | `ActivityLog`                                                                                          |
| Questions with options that clarify a task                             | `Questionnaire`                                                                                        |
| A file in a message or in the reply field                              | `Attachment`, several in a `Row`                                                                       |
| Pictures of a message                                                  | `Gallery`: one picture at its size, several in a grid, a click opens it large                          |
| A file opened large: a picture, video, audio, HTML, Markdown, code     | `Lightbox`: by the extension of `name`, others only download (PDF: see `AGENTS.md`)                    |
| Text as Pachca shows it, written by employees                          | `Markdown`: HTML in it stays text                                                                      |

Messages go adjacent, with no `Stack` gap between them; a bot's message has `bot`, a failed one `status="failed"` with `onRetry` and `onDelete` in its menu. Files in a `Row` go with a gap of 8 in a message and 4 in the reply field. The type of a file sets the icon and the colour of its tile: do not override `icon` or `color`; a picture or a video fills the tile with its `thumbnail`.

Values:

| The value                                          | Take                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The status of a record                             | `Badge` with `tone`: waiting `yellow`, in progress `blue`, done `green`, refused `red`; `size="md"` only next to a large heading; `icon` before the text when it carries the meaning: `clock` at a deadline                                                                                        |
| A tag or a category from the data, with its colour | `Tag`: a dot and a name, Pachca's tag colours are listed in its `color`                                                                                                                                                                                                                            |
| How many new or waiting                            | `Counter`; unread or a state in a row: `Dot`, with a label in `children` («В сети»)                                                                                                                                                                                                                |
| An employee                                        | `Person` with `presence` (the dot «в сети») and `status` (an emoji, its title in a hint); a picture alone `Avatar`, several `AvatarGroup`; contacts by a tap or hover: `PersonCard` around `Person` or `Avatar`; `Avatar` with `icon` and `tone` is a tinted icon tile: `start` of a `SettingsRow` |
| The mark of a section or a category                | `EmojiIcon`, `Icon` by name                                                                                                                                                                                                                                                                        |

A badge has no colour of its own: a coloured category is always a `Tag`. The tags of a `PersonCard` may carry colours from the data (`{ name, color }`) and go in one row with «+N» for the rest, its actions are buttons of the regular size.

Nothing fits (notes on a board, a seat map): own markup next to the components, [look.md](references/look.md#own-markup). A second component library brings its own look into the app: take Pachca's components.

## A screen from components

1. Every app has a header, the top row of its root `Page`: the section tabs, a `title` with its back arrow, the search and the buttons all have their place there, it stays put while the screen scrolls and shares its row with Pachca's «⋯ ✕». An app of one screen has it too: a `title` or the search, and the buttons. The header is a default like Pachca's look itself: leave it out when the app is not a work tool (a game, a full-screen canvas: [The look](#the-look)) or the person wants a screen without one. A work screen without a header starts with a row (`Toolbar`, `Heading`, `Tabs`, the head of a calendar), and that row stands next to «⋯ ✕» instead. With sections it is one `Page` with `NavTabs` in the root of the router. Each section has its address, `/` redirects to the first one, a record lives under its section (`/items/$id`). The app has one header: no second row of tabs and no second head under it. On a computer Pachca draws no header over the app, only «⋯ ✕» in the corner; only the mobile apps show the app's name above it. No heading with the app's name: a `title` names a section or a record.
2. One `Button variant="primary"` per screen, in `actions` of the header or of a `Toolbar` with the count and filters on its left; the search of the section stands in the header (`<SearchInput head />`). On a screen of `Calendar` the button goes into `actions` of the calendar; filters that the screen needs stay in a `Toolbar` above it. Buttons in a `SettingsRow` and in `actions` of a `Card` are of the regular size, `size="sm"` is for a row of a list or a table. Several text settings of one record are one `Form` in a `Card` with one «Сохранить», not a button next to each field.
3. Four states: loading (the `undefined` of `useQuery` goes into `List`, `Table`, `Board`, a chart or a calendar as it is, a screen of one record returns `<Loading />`, which centres itself in the free height), empty (`Empty` with the first action), error (`ErrorScreen` of the router, the tabs stay), data. Where a role decides, a fifth: `Empty` with `icon="lock"`.
4. A screen of one record takes the app's header: `<Page width="narrow" title="Заявка" back={<Link to="/items" />} actions={…}>` inside the root `Page` puts the back arrow, the record's title and its buttons in place of the tabs, and the tabs return when the employee leaves. A `Card` has no back arrow. One rare action is an `IconButton` in `actions`, several go into a `Menu`, a link or deleting goes into the `footer` of the record's `Card`.
5. A handler returns the promise of the call: `onClick={() => remove({ id })}`. The button shows it is busy, a refusal comes as a toast, in a form as a line above the button. No `try`/`catch` and no busy flag of your own.
6. A window is open while it is drawn: `{adding && <NewRequest onClose={() => setAdding(false)} />}`. Deleting asks `confirm` first.
7. The gaps come with `Page`, `Card`, `Stack` and `Row`: no margins of your own.

The blocks keep all of this. Before you write a screen, find its block in [screens.md](references/screens.md) and read its file: copy it, put in your fields and texts.

## The width of a screen

One rule decides it:

| The screen shows                                                               | Width                                        | `Page`                                                      |
| ------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------- |
| Many records: a table, a list, a board, a catalog of cards, a calendar, a feed | The whole window, with 20-pixel page gutters | Nothing to set: `width` is `full` by default                |
| One record, settings, a form on a screen of its own                            | A centred column of cards up to 800 pixels   | The screen wraps itself in a nested `<Page width="narrow">` |

- `width` of `Page` is `full` or `narrow`, and `full` is the default, so the root `Page` and every list screen set nothing.
- Records fill the width: more columns of a table fit before it scrolls sideways, a board shows more columns, a catalog more cards in a row (`Grid` of `Card`, cards from about 300 pixels: `min={300}`; three cards and more keep their width and leave the rest of a row empty, as the bot catalog does).
- A record, settings and a form keep a column no wider than 800 pixels: a line of text stays readable and the fields do not stretch. The nested `<Page width="narrow">` narrows the column only, the tabs and the buttons stay with the shared `Page`.
- In the sidebar and on a phone both are the whole width, with gutters and gaps of 12 pixels.

## The first screen

- It answers the question colleagues come with, without a click: who is on duty today, what waits for me, where my request is.
- One main action, worded as a verb or a noun: «Подать заявку», «Заявка». Filters on the left of it.
- A form asks only what the app cannot know: the author and the time come by themselves.
- Different roles see the same screen with fewer actions. Settings live on their own screen. The server checks anyway.
- A colour carries one meaning everywhere: the tones of `Badge` above. Texts as in Pachca: short, no ids or codes, an error says what happened and what to do next.

## The sidebar and the phone

The same code opens in three places:

| Where                                          | Width                                  | Input                                                        |
| ---------------------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| The main window of Pachca on a computer        | All the room right of Pachca's menu    | Mouse, keyboard, hover                                       |
| The sidebar of Pachca next to a chat           | About 350 pixels                       | Mouse, keyboard, hover                                       |
| The Pachca app for iOS and Android, a web view | The whole screen, about 360–430 pixels | Touch only, a virtual keyboard over the bottom of the screen |

Make it work at 350 pixels first: what holds in the sidebar holds on a phone. Inside `Page` the components rebuild themselves:

- The header of `Page`: the search takes its own row across the width, except in a header of only the search and buttons, without `title` and tabs: it stays one row, and the `placeholder` of the search says what is searched («Поиск заявок…»). Buttons with `narrowIcon` become icons; in a header without `title` (700 pixels and narrower) every button does when each has an icon. Next to a title the sidebar has room for two icon buttons: the rest goes into a `Menu`.
- `Toolbar`: the filters and buttons wrap, a leading `Text` count («46 участников») takes its own row. The first `Toolbar` of a screen stays on top while it scrolls. The search of a section (`SearchInput head`) takes a row of its own under the tabs of the header.
- `Segments` wraps onto new lines, and chips are left to wrap: `wrap={false}` (one row that scrolls sideways) is only for a short row of segments. Chips in a `Toolbar` turn into one such row by themselves, so the pinned filter row does not take half of the screen; the columns of `Board` scroll sideways.
- `Button`, `ButtonGroup`: a label wider than its column ends in «…», a `link` button wraps. A `ButtonGroup` of three text buttons cuts every label at 350 pixels: keep two parts, or separate buttons in a `Row`, which wraps.
- `Row`: parts wrap. An `Input` with text at both ends or with a button inside keeps at least 240 pixels and goes to the next line rather than shrink: on a phone give it its own line.
- `ListItem`: the sum goes under the description; the buttons of `end` stay on the right and drop to a line of their own only when the text would keep less than 120 pixels.
- `Table`: scrolls sideways inside itself, columns with `hideWhenNarrow` hide: keep the first column and the status. The selection checkboxes always sit in the first column, which then stays in a narrow table too.
- `Calendar`: from 512 pixels of the container down one day, a list by days titled «Сегодня», «Завтра» or the weekday, the names above the bars. A `Button` in their `actions` with an `icon` (or `narrowIcon`) becomes an icon button instead of wrapping its text. On touch an hour of the week view is 64 pixels, and without `onOpen` a tap on an event opens a panel with its whole title and time.
- Charts: from 512 pixels down the legend of a ring goes under it, the label of a horizontal bar over the bar.
- `Steps`, `Grid`: a column (steps go into a row only above 700 pixels); fewer columns, the gap 12.
- `Breadcrumb`, `Sidebar`: the last two levels, links 44 pixels tall under a finger; the menu folds under a button with the current section from 700 pixels of the container down, its rows are 44 pixels on touch.
- `Dialog`, `FormDialog`, `confirm`, `Command`: below 720 pixels they fill the screen and slide in from the right. With Pachca's corner buttons the header starts below them. `Command` gets a cross in its top row, rows 44 pixels high and no shortcut keys.
- `Sheet`, `Drawer`: the whole width; `Drawer` closes with a cross, its buttons stack across the width.
- `MessageList`: with a number on a phone no higher than 70% of the screen, and at its edge a finger scrolls the screen; `height="fill"` takes the rest of the screen for a chat screen.
- `toast`: bottom right, sized to its text, 24 pixels from the edges, on a phone too. A finger dismisses it by swiping right or down.

On touch they already have targets of at least 44 pixels, pressed feedback without a hover that sticks, the same text sizes as on desktop, a first tap on a chart or a free slot that shows it and a second that presses. What they cannot give is what a phone does not have:

| Never rely on                                                                            | Missing on a phone                                   | Instead                                                                                                   |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Tooltip`, the hint of `IconButton`, the name on `Avatar` and `AvatarGroup`, `HoverCard` | Hover                                                | The meaning on the screen: a label, a `Person`, a `PersonCard`, which opens by a tap                      |
| `ContextMenu`                                                                            | The right click, a long press on some phones         | The same items in a `Menu` or as buttons                                                                  |
| Dragging: a card of `Board` by the mouse, own drag                                       | Drag                                                 | A button or a `Menu` item; `Board` moves a card from its menu                                             |
| A shortcut: `Kbd`, `Command` opened by a key                                             | The keyboard                                         | A visible button that does the same: `Command` always has a button that opens it, the key only adds to it |
| An action only in a `toast`                                                              | Time: it hides by itself and a finger swipes it away | The action on the screen too                                                                              |

Own markup: nothing fixed wider than 350 pixels, the wide layout added by `@container` or `@media (min-width: …)`. On a computer Pachca draws its buttons «⋯ ✕» over the top right corner, the mobile apps do not: [look.md](references/look.md#pachcas-corner).

Check it: `npx pachca-app preview --shots --view panel,phone` until exit 0, then the PNGs. After the copy is up, the person opens it in the sidebar (**Открыть в боковой панели** in the «⋯» menu in its top right corner) and on the phone: they send the link from the `web` line to themselves in a direct message in Pachca and tap it. Snapshots show the layout, the phone shows the real web view.

## The look

Pachca's design system is the default, and the one to recommend: the app looks like a part of Pachca, the apps of a workspace look alike, the components take the workspace colour by themselves, as Pachca around the app does, and there is nothing to do. The person may want their own style: the same components take five values, a font file and a logo, and the screens stay as they are. All of this is a default for a work tool (requests, a register, a board, a calendar, a dashboard, settings), not a rule for every app. Read the task first: a game, a drawing or music toy, a quiz show, a greeting, anything whose point is its own picture gets an interface of its own from the first version, without the question and without Pachca's header, cards and tabs around it. The person expects a game to look like a game: [look.md](references/look.md#an-interface-of-its-own).

- The question is one line of the first answer (step 2 of `pachca-apps`). No answer means Pachca's design system. Write the answer into «Заметки этого приложения» of `AGENTS.md`.
- The workspace colour: the components and the `--pachca-*` colours follow it before the first frame and on the fly. Never set `--pachca-primary` without a request: the components would part from the colour of Pachca around them. Own markup takes the main colour by its variable, not by `#…`. `npx pachca-app preview --shots --space-color 155,0.15,0.56` shoots the screens in a workspace colour (the hue, the saturation and the lightness of the workspace settings).
- Their own style, an interface of its own, a logo, one theme only, a font and pictures, own markup and the way back: [look.md](references/look.md).

## Check the look

`npx pachca-app preview --shots` builds the screens with the answers of `preview.ts` and shoots each shot in four views. Nothing runs and nothing reaches Pachca.

| View                  | What it is                                    | Look at                                                                     |
| --------------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| `panel`, `panel-dark` | The sidebar, 350 pixels, both themes          | Cut labels, the corner of Pachca's buttons, own colours in the dark theme   |
| `phone`               | A phone, 390 pixels, touch instead of a mouse | Nothing wider than the screen, every action within a tap, forms and windows |
| `window`              | The main window, 1100 pixels                  | The width rule above, empty space, the main button                          |

`--view all` adds `phone-dark` and `window-dark`, `--tall` shoots a long screen whole, a shot name or an address narrows the run. Read the report first: fix every `✖` (wider than the screen, beyond the edge, under Pachca's buttons, an error on the page, a query without a sample), weigh every `!` (scrolls sideways inside, cut with «…», more below). Every run rewrites `.preview` with its own views, so make the last run without `--view`, then open the PNGs of the screens you changed, at least `panel` and `phone`. Samples that break a layout (a long surname first, an empty field, zero records, several months) belong in `preview.ts`: step 6 of `pachca-apps`. `npx pachca-app preview` left running shows the sidebar, the phone and the window side by side to the person.

## Before showing

Read the screens by code, then by snapshots:

- Screens import from `@pachca/app-react/ui` only. No `src/ui` folder, no `src/errors.ts`, no rule on a tag (`button`, `a`, `input`, `main`) in `src/styles.css`, whose first line stays `@import "@pachca/app-react/ui.css";`.
- Every screen has its four states, the width of the table above, one main button.
- Icon buttons are `IconButton` with `label`. A list or a table that grows is read in parts: `hasMore` and `onLoadMore`, `LoadMore` after a grid of cards. `List` and `Table` keep their rows while `useQuery` with the new `limit` loads, so pass its rows as they are; a grid before `LoadMore` is drawn by the screen, which keeps the previous part through `shown` (the `LoadMore` example of the docs).
- Nothing the employee needs lives only in a `Tooltip`, a hint, a hover, a right click, a drag or a shortcut.
- Own markup only where no component fits, with own classes and colours by `--pachca-*`.

## Pitfalls

- A nested `Page` with `tabs` or `actions` and no `title` draws a second header under the first; with a `title` it takes the app's header, which is what a record's screen does. The tabs live in the root `Page`, a screen of its own width is only `<Page width="narrow">`.
- A `<dialog>` of your own with fields from the components inside: their popups cannot be clicked there. Take `Dialog` or `FormDialog`.
- A colour as a single hex stays the same in the dark theme: write it as `light-dark(light, dark)`.
- A rule on a tag repaints the components too: give own markup its own classes.
- Browser `alert`, `confirm` and `prompt` do not open in Pachca's frame: `confirm` of the components and `FormDialog`.
- A chart library, an icon set or a second design system brings another look: everything is already in `@pachca/app-react/ui`.

## Read more

- [references/screens.md](references/screens.md): which block of the package a screen starts from (shell, side menu, list, filter row, table, board, record, panel, form, dashboard, charts, calendars, settings, chat, states) and how data gets in: the router, statuses, a list read in parts, a form with a file, a record, a table
- [references/record.md](references/record.md): a record edited in the `Sheet` it was opened in (view, the form, one save button, unsaved changes) and comments under a record with `MessageInput`
- [references/look.md](references/look.md): Pachca's design system, the person's own style or an interface of its own (a game, a full-screen canvas), a logo, fonts and pictures, own markup and Pachca's corner, an app made before the components, back to Pachca's look
- <https://dev.pachca.com/guides/apps/components.md>: every component in one table with what it is for; <https://dev.pachca.com/guides/apps/blocks.md>: the blocks with shots and code
- <https://dev.pachca.com/guides/apps/interface.md>: the theme, the workspace colour, sizes, «Экран на телефоне», own style; <https://dev.pachca.com/guides/apps/preview.md>: shots and the report
- The app itself, from a request to colleagues → `pachca-apps`
