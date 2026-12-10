---
name: pachca-apps-design
description: 'Дизайн экранов приложений Пачки: какой компонент взять под задачу, как сложить экран, ширина экрана, сайдбар рядом с чатом, телефон и касание, дизайн-система Пачки и цвет пространства или свой стиль (цвета, шрифт, логотип), своя вёрстка рядом с компонентами, проверка снимками. Когда: «какой компонент взять», «список или таблица», «сделай экран удобным на телефоне», «в сайдбаре всё съезжает», «в цветах нашей компании, не в стиле Пачки», «добавь наш логотип и шрифт», «поменяй вид приложения», «верни как в Пачке», «переведи приложение на компоненты», "which component", "custom theme for the app", "make the app look like our brand", "the screen breaks on a phone". Not for: whether it is an app, the first answer, schema, functions, rights, the bot, the copy, consent, access, later changes and refusals → pachca-apps; a report or slides to read once → pachca-reports.'
---

# Screens and the look of a Pachca app

Every screen of a Pachca app is made of the components of `@pachca/app-react/ui`, Pachca's design system. They look like Pachca in both themes and take the workspace colour, rebuild themselves in the 350-pixel sidebar next to a chat and on a phone, take touch, the keyboard and a screen reader, and draw loading, a busy button and a refusal. This skill decides which component takes which job, how a screen is put together, how wide it is, what changes in the sidebar and on a phone, and how the look changes. The app itself (is it an app, the schema, functions, rights, the bot, the copy, the upload) is `pachca-apps`: this skill is its step 4 and the look line of its step 2.

| What you need to know                                      | Where it is                                                                                                                                                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Props of a component, all its values                       | «Вид и тема» in `AGENTS.md` of the app folder and `node_modules/@pachca/app-react/dist/ui/<Name>.d.ts`, matching the SDK installed there. <https://dev.pachca.com/guides/apps/components.md> and its pages |
| Whole screens to copy: router, list, form, record, table   | [screens.md](references/screens.md)                                                                                                                                                                        |
| The person's own style, a logo, own markup, an old app     | [look.md](references/look.md)                                                                                                                                                                              |
| The frame: themes, the sidebar, the phone, Pachca's corner | <https://dev.pachca.com/guides/apps/interface.md>                                                                                                                                                          |
| Shots and their report                                     | <https://dev.pachca.com/guides/apps/preview.md>                                                                                                                                                            |

Speak to the person of what colleagues see and do: «список заявок с фильтром по статусу», «окно с формой», not of components.

## When to use

- A screen is built or changed: which component, the layout, the width, the first screen.
- The look: Pachca's design system or the team's colours, font and logo, «верни как в Пачке».
- A screen breaks in the sidebar or on a phone: a cut label, a page that scrolls sideways, a lost button, something that works only by hover.
- An app made before the components moves to them.

## Which component

Choose by the shape of the task, not by its topic. The props: `AGENTS.md` and the pages above.

Many records:

| The screen shows                                                                    | Take                                                                                                                                                       |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Records one under another: a title, a status, a person, a sum; a row opens a record | `List` of `ListItem`. The sidebar and a phone read it best                                                                                                 |
| Many fields to compare, sort or select several                                      | `Table`. From four or five fields, or when people compare columns                                                                                          |
| Records that move through steps, the column is their status                         | `Board` of `BoardCard`. When the status is only a fact, a `List` with a `Filter` reads better                                                              |
| Cards of one size: a catalog, projects, people                                      | `Grid` of `Card`; a short row of them in a band, news or screenshots: `Carousel`                                                                           |
| Events by days: releases, deadlines, meetings                                       | `CalendarMonth`                                                                                                                                            |
| Bookings by the hour: a room, a car                                                 | `CalendarWeek`, a `Filter` of rooms above it, a free slot opens the form, a booking opens in `Sheet`; `weekStart` gives the Monday for the query of a week |
| Who is when: vacations, duty, trips, a row per employee                             | `Timeline`                                                                                                                                                 |
| A list that goes on                                                                 | `LoadMore` at its end. Numbered pages, when people jump to «страница 7»: `Pagination`                                                                      |

One record:

| The screen shows                                                                       | Take                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A record at its own address, opened by a link from a list or from the bot              | A screen under its section (`/items/$id`): `Card` with `Facts`, a long text in `ExpandableText` of `Markdown`                                                                                                                                                                                          |
| Who approved and who is next, the stages of a process                                  | `Steps` in the card of the record                                                                                                                                                                                                                                                                      |
| Details one looks at and closes, back in the same place: a booking, a row of a summary | `Sheet`                                                                                                                                                                                                                                                                                                |
| A short choice from the bottom, filters on a phone                                     | `Drawer`                                                                                                                                                                                                                                                                                               |
| Settings                                                                               | `Card` of `SettingsRow`, each with a `Switch`, a `Select` or a button; rare ones in `Collapsible`, groups in `Accordion`                                                                                                                                                                               |
| Parts of a screen                                                                      | `Heading` over a part, `Text` for a paragraph, `Stack` and `Row` for own groups, `Divider` between parts                                                                                                                                                                                               |
| A value to copy: an address, a key, a link                                             | `CopyField`, a button alone `CopyButton`: the icon confirms with a toast, the labelled one (`variant="button"`) can be `wide` under a description in a card or a dialog; code the app shows: `CodeBlock`, it scrolls long lines sideways and has a «Переносить строки» button, so do not pre-wrap them |

Input:

| The task                                                          | Take                                                                                                                  |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A new record or an edit                                           | `FormDialog`: it shows a refusal above its button and closes itself after success                                     |
| A form that stays on the screen: settings, a comment above a list | `Form` in a `Card`                                                                                                    |
| The values of a form                                              | `useForm`, `{...form.field("title")}`, for a flag `{...form.check("ok")}`                                             |
| Text, a number                                                    | `Input`, `Textarea`, `NumberInput` with `unit`, a code from an SMS `OtpInput`                                         |
| A number within limits where the place on a scale matters         | `Slider`, from and to `RangeSlider`. An exact sum is a `NumberInput`                                                  |
| A date, a period, a time                                          | `DateInput` (days from `today` and `addDays`), `DateRangeInput`, `TimeInput`; an open month on the screen: `Calendar` |
| Files                                                             | `FileInput`                                                                                                           |
| A control of your own                                             | `Field` around it: the label, the hint and the error                                                                  |

Choosing:

| What is chosen                                                    | Take                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One of two to five short options, all visible: a view, a period   | `SegmentedControl`                                                                                                                                                                                                                                                                                                |
| One of several, each with an explanation                          | `RadioGroup`                                                                                                                                                                                                                                                                                                      |
| One of up to twenty                                               | `Select`                                                                                                                                                                                                                                                                                                          |
| One of a long list, with search                                   | `Combobox`                                                                                                                                                                                                                                                                                                        |
| Several                                                           | `MultiSelect`; tags with their colours: options with `color`                                                                                                                                                                                                                                                      |
| An employee, several                                              | `PeopleSelect`, `PeopleMultiSelect`                                                                                                                                                                                                                                                                               |
| Yes or no in a form                                               | `Checkbox`                                                                                                                                                                                                                                                                                                        |
| A setting that acts at once                                       | `Switch`                                                                                                                                                                                                                                                                                                          |
| Which records a list shows                                        | `Filter`, several at once `FilterMulti`; a row of filters above a table: `Select`, `MultiSelect`, `Combobox` or `PeopleSelect` with `variant="filter"`, each as wide as its text up to 256 pixels, its list as wide as the longest option                                                                         |
| Several switches in one row (days of the week), one on-off button | `ToggleGroup`: equal-width buttons across the row, the checked ones tinted, as the repeat days in Pachca, with `iconOnly` a row of formatting icons; `Toggle`. Related buttons as one block (an action with its menu arrow, «Назад» and «Вперёд»): `ButtonGroup`; a group of only `IconButton` is a bordered card |
| A search over the list                                            | `SearchInput` in `Toolbar` or in the header of `Page`: up to 360 pixels in a wide header or `Toolbar`, the whole width of a narrow row or a column                                                                                                                                                                |

Feedback:

| What happened                                          | Take                                                                                                                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An action went through                                 | `toast`. A refusal the components show themselves                                                                                                                                            |
| A step that cannot be undone: deleting                 | `confirm` with `danger`                                                                                                                                                                      |
| Something that stays on the screen: a limit, a warning | `Banner`                                                                                                                                                                                     |
| No records yet                                         | `Empty` that says what to do first, with its action                                                                                                                                          |
| Loading                                                | `undefined` into the component as it is; a screen of one record returns `Loading` (`<Loading />`), centred in the free height by itself, no wrapper; own markup `Skeleton`, inline `Spinner` |
| The screen failed                                      | `ErrorScreen` in `defaultErrorComponent` of the router; the text of a refusal in own markup: `errorText`                                                                                     |

Navigation and actions:

| The task                                                   | Take                                                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Two to five sections, each with its address                | `NavTabs` of `NavTab` in `tabs` of the root `Page`                                            |
| Several lists inside one screen, no address of their own   | `Tabs`                                                                                        |
| A long list of sections with groups: settings, a directory | `Sidebar`, a side menu of sections                                                            |
| Where the employee is, deep inside                         | `Breadcrumb`. One step back is a `ghost` button with `arrow-left`                             |
| The main action                                            | `Button` with `variant="primary"`, one per screen                                             |
| An action of a row or a record                             | `IconButton` with `label`, several in `Menu` behind `IconButton icon="ellipsis"`              |
| A small panel at a button: options of a view               | `Popover`                                                                                     |
| Commands found by a word                                   | `Command`, opened by a button too                                                             |
| A hint, the right click, a card on hover, a key            | `Tooltip`, `ContextMenu`, `HoverCard`, `Kbd`: additions only, see «The sidebar and the phone» |

Numbers:

| The screen shows                                          | Take                                                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Key figures on top of a summary                           | `Grid` of `Stat` with `trend`, below it a `Card` per chart                                                     |
| Values by months, departments, statuses                   | `BarChart`: `stacked` splits a bar, `orientation="horizontal"` for long labels                                 |
| How a value changed over time                             | `LineChart`                                                                                                    |
| Parts of a whole                                          | `DonutChart` with the sum in the centre, it folds small parts into «Другое» itself; `PieChart` without the sum |
| How much of a whole is done, a ring per indicator         | `RadialChart`; a bar with a label: `Progress`                                                                  |
| Several indicators of one or a few objects on common axes | `RadarChart`                                                                                                   |
| A small line next to a number, in a table row             | `Sparkline`                                                                                                    |

A chart draws its legend, tooltip, loading and the table for a screen reader itself: no chart library and no table of your own for it. The query returns the sums of a period, not all records.

Feeds and assistants:

| The screen shows                                                       | Take                                                                                                                                                              |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A feed: a chat with an assistant, comments on a record, a log of calls | `Message` rows and `Marker` dates inside `MessageScroller`, or in a `Card` when there is no scroll: the messages go adjacent, no `Stack` gap between them         |
| An assistant's answer that types letter by letter                      | `Bubble`                                                                                                                                                          |
| The progress of an assistant's work or of a long operation             | `Trace`                                                                                                                                                           |
| Questions with options that clarify a task                             | `Questionnaire`                                                                                                                                                   |
| A file in a message or in the reply field                              | `Attachment`: several in a `Row`, gap 8 in a message, 4 in the reply field. Its type sets the icon and the colour as in Pachca: do not override `icon` or `color` |
| Text as Pachca shows it, written by employees                          | `Markdown`: HTML in it stays text                                                                                                                                 |

Values:

| The value                                          | Take                                                                                                                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The status of a record                             | `Badge` with `tone`: waiting `yellow`, in progress `blue`, done `green`, refused `red`. A badge has no colour of its own: a coloured category is always a `Tag`                                                                            |
| A tag or a category from the data, with its colour | `Tag`: a dot and a name, Pachca's tag colours are listed in its `color`                                                                                                                                                                    |
| How many new or waiting                            | `Counter`; unread or a state in a row: `Dot`                                                                                                                                                                                               |
| An employee                                        | `Person`; a picture alone `Avatar`, several `AvatarGroup`; contacts by a tap or hover: `PersonCard` around `Person` or `Avatar`, its tags may carry colours from the data (`{ name, color }`), its actions are buttons of the regular size |
| The mark of a section or a category                | `EmojiIcon`, `Icon` by name                                                                                                                                                                                                                |

Nothing fits (notes on a board, a seat map): own markup next to the components, [look.md](references/look.md#own-markup). A second component library brings its own look into the app: take Pachca's components.

## A screen from components

1. One `Page` with `NavTabs` in the root of the router. Each section has its address, `/` redirects to the first one, a record lives under its section (`/items/$id`), so the tab stays chosen on it. Pachca draws the header with the app's name: no heading with it.
2. One `Button variant="primary"` per screen, in `actions` of `Toolbar` with search and filters on its left. On a screen of `CalendarWeek`, `CalendarMonth` or `Timeline` it goes into `actions` of the calendar, with no `Toolbar` above.
3. Four states: loading (the `undefined` of `useQuery` goes into `List`, `Table`, `Board`, a chart or a calendar as it is, a screen of one record returns `<Loading />`, which centres itself in the free height), empty (`Empty` with the first action), error (`ErrorScreen` of the router, the tabs stay), data. Where a role decides, a fifth: `Empty` with `icon="lock"`.
4. A screen of one record: back is `<Button variant="ghost" icon="arrow-left" render={<Link to="/items" />}>`, one rare action is an `IconButton` in `actions` of its `Card`, several go into a `Menu`.
5. A handler returns the promise of the call: `onClick={() => remove({ id })}`. The button shows it is busy, a refusal comes as a toast, in a form as a line above the button. No `try`/`catch` and no busy flag of your own.
6. A window is open while it is drawn: `{adding && <NewItem onClose={() => setAdding(false)} />}`. Deleting asks `confirm` first.
7. The gaps come with `Page`, `Card`, `Stack` and `Row`: no margins of your own.

The blocks of [screens.md](references/screens.md) keep all of this: copy one, put in your fields and texts.

## The width of a screen

Pachca's own screens follow one rule, and so do the apps:

| The screen shows                                                               | Width                                        | `Page`                                                      | In Pachca                                                                        |
| ------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Many records: a table, a list, a board, a catalog of cards, a calendar, a feed | The whole window, with 20-pixel page gutters | Nothing to set: `width` is `full` by default                | «Участники», both tabs of «Боты», «Напоминания», «Треды», «Важные сообщения»     |
| One record, settings, a form on a screen of its own                            | A centred column of cards up to 800 pixels   | The screen wraps itself in a nested `<Page width="narrow">` | The API settings, the page of one bot, the Exchange and Google Calendar settings |

- `width` of `Page` is `full` or `narrow`, and `full` is the default, so the root `Page` and every list screen set nothing.
- Records fill the width: more columns of a table fit before it scrolls sideways, a board shows more columns, a catalog more cards in a row (`Grid` of `Card`, cards from about 300 pixels: `min={300}`; three cards and more keep their width and leave the rest of a row empty, as the bot catalog does).
- A record, settings and a form keep a column no wider than 800 pixels: a line of text stays readable and the fields do not stretch. The nested `<Page width="narrow">` narrows the column only, the tabs and the buttons stay with the shared `Page`.
- In the sidebar and on a phone both are the whole width.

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

| Component                                       | In the sidebar and on a phone                                                                                                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The header of `Page`                            | The search takes its own row across the width, buttons keep only their icons when each has one                                                                                                                                                          |
| `Toolbar`                                       | The search takes its own row across the width with the filters below it, a leading `Text` count («46 участников») takes its own row, buttons wrap to the next row                                                                                       |
| `Filter`, `FilterMulti`, the columns of `Board` | Scroll sideways (filter chips below 512 pixels of the container)                                                                                                                                                                                        |
| `Button`, `ButtonGroup`                         | A label wider than its column ends in «…», a `link` button wraps. A `ButtonGroup` of three text buttons cuts every label at 350 pixels: keep two parts, or separate buttons in a `Row`, which wraps                                                     |
| `Row`                                           | Parts wrap. An `Input` with text at both ends or with a button inside keeps at least 240 pixels and goes to the next line rather than shrink: on a phone give it its own line                                                                           |
| `ListItem`                                      | The sum and a button with text go under the description                                                                                                                                                                                                 |
| `Table`                                         | Scrolls sideways inside itself, columns with `hideInPanel` hide: keep the first column and the status. The selection checkbox sits in the first visible column, so a table with selectable rows keeps its first column without `hideInPanel`            |
| `CalendarWeek`, `CalendarMonth`, `Timeline`     | From 512 pixels of the container down: one day; a list by days titled «Сегодня», «Завтра» or the weekday; the names above the bars. A `Button` in their `actions` with an `icon` (or `compactIcon`) becomes an icon button instead of wrapping its text |
| Charts                                          | From 512 pixels down the legend of a ring goes under it, the label of a horizontal bar over the bar                                                                                                                                                     |
| `Steps`, `Facts`, `Grid`                        | A column (steps go into a row only above 700 pixels); a long value under its label; fewer columns, the gap 12                                                                                                                                           |
| `Breadcrumb`, `Sidebar`                         | The last two levels, links 44 pixels tall under a finger; the menu folds under a button with the current section from 700 pixels of the container down, its rows are 44 pixels on touch                                                                 |
| `Dialog`, `FormDialog`, `confirm`, `Command`    | Below 720 pixels they fill the screen and slide in from the right, as the web windows do. With Pachca's corner buttons the header starts below them. `Command` gets a cross in its top row, rows 44 pixels high and no shortcut keys                    |
| `Sheet`, `Drawer`                               | The whole width; `Drawer` closes with a cross, its buttons stack across the width                                                                                                                                                                       |
| `toast`                                         | Bottom right, sized to its text, 24 pixels from the edges, on a phone too. A finger dismisses it by swiping right or down                                                                                                                               |

On touch they already have targets of at least 44 pixels, pressed feedback without a hover that sticks, 16-pixel text in fields so that iOS does not zoom, a first tap on a chart or a free slot that shows it and a second that presses. What they cannot give is what a phone does not have:

| Never rely on                                                                            | Missing on a phone                                   | Instead                                                                                                   |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Tooltip`, the hint of `IconButton`, the name on `Avatar` and `AvatarGroup`, `HoverCard` | Hover                                                | The meaning on the screen: a label, a `Person`, a `PersonCard`, which opens by a tap                      |
| `ContextMenu`                                                                            | The right click, a long press on some phones         | The same items in a `Menu` or as buttons                                                                  |
| Dragging: a card of `Board` by the mouse, own drag                                       | Drag                                                 | A button or a `Menu` item; `Board` moves a card from its menu                                             |
| A shortcut: `Kbd`, `Command` opened by a key                                             | The keyboard                                         | A visible button that does the same: `Command` always has a button that opens it, the key only adds to it |
| An action only in a `toast`                                                              | Time: it hides by itself and a finger swipes it away | The action on the screen too                                                                              |

Own markup: nothing fixed wider than 350 pixels, the wide layout added by `@container` or `@media (min-width: …)`. In the web Pachca draws its buttons «⋯ ✕» over the top right corner, the mobile apps do not: [look.md](references/look.md#pachcas-corner).

Check it: `npx pachca-app preview --shots --view panel,phone` until exit 0, then the PNGs. After the copy is up, the person opens it in the sidebar (the button **Открыть в боковой панели** in the app header) and on the phone: they send the link from the `web` line to themselves in a direct message in Pachca and tap it. Snapshots show the layout, the phone shows the real web view.

## The look

Pachca's design system is the default, and the one to recommend: the app looks like a part of Pachca, the apps of a workspace look alike, the components take the workspace colour by themselves, as Pachca around the app does, and there is nothing to do. The person may want their own style: the same components take five values, a font file and a logo, and the screens stay as they are.

- The question is one line of the first answer (step 2 of `pachca-apps`). No answer means Pachca's design system. Write the answer into «Заметки этого приложения» of `AGENTS.md`.
- The workspace colour: the components and the `--pachca-*` colours follow it before the first frame and on the fly. Never set `--pachca-primary` without a request: the components would part from the colour of Pachca around them. Own markup takes the main colour by its variable, not by `#…`. `npx pachca-app preview --shots --space-color 155,0.15,0.56` shoots the screens in a workspace colour (the hue, the saturation and the lightness of the workspace settings).
- Their own style, a logo, one theme only, a font and pictures, own markup and the way back: [look.md](references/look.md).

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
- Icon buttons are `IconButton` with `label`. A list that grows is read in parts with `LoadMore`.
- Nothing the employee needs lives only in a `Tooltip`, a hint, a hover, a right click, a drag or a shortcut.
- Own markup only where no component fits, with own classes and colours by `--pachca-*`.

## Pitfalls

- A nested `Page` with its own `tabs` or `actions` draws a second header under the first. The tabs live in the root `Page`, a screen of its own width is only `<Page width="narrow">`.
- A `<dialog>` of your own with fields from the components inside: their popups cannot be clicked there. Take `Dialog` or `FormDialog`.
- A colour as a single hex stays the same in the dark theme: write it as `light-dark(light, dark)`.
- A rule on a tag repaints the components too: give own markup its own classes.
- Browser `alert`, `confirm` and `prompt` do not open in Pachca's frame: `confirm` of the components and `FormDialog`.
- A chart library, an icon set or a second design system brings another look: everything is already in `@pachca/app-react/ui`.

## Read more

- [references/screens.md](references/screens.md): whole files of `docs-screens`: the router, statuses, a list with `LoadMore`, a form in a window, a record, a table
- [references/look.md](references/look.md): Pachca's design system or the person's own style, a logo, fonts and pictures, own markup and Pachca's corner, an app made before the components, back to Pachca's look
- <https://dev.pachca.com/guides/apps/components.md>, [forms](https://dev.pachca.com/guides/apps/components-forms.md), [lists and tables](https://dev.pachca.com/guides/apps/components-data.md), [charts and calendars](https://dev.pachca.com/guides/apps/components-charts.md): every component with its props and an example
- <https://dev.pachca.com/guides/apps/interface.md>: the theme, the workspace colour, sizes, «Экран на телефоне», own style; <https://dev.pachca.com/guides/apps/preview.md>: shots and the report
- The app itself, from a request to colleagues → `pachca-apps`
