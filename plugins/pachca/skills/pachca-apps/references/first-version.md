# The first version: what to ask, what to assume, what to show

## The first answer

One message, readable in half a minute, in this order:

1. What they get: the name, the main screen, who sees and who changes.
2. Which ready app it starts from and what changes in it.
3. At most three questions, each with its default in the same line.
4. The look: Pachca's design system (recommended) or their own style.
5. What happens next: a copy only they can open, then the working app after their yes.
6. What is needed from them.

While the answer is on its way do what can be undone: read the pages, check Node.js, the CLI and the sign-in. The person's name and time zone come from the server instructions or `pachca_get_my_card`, the chat they mean from `pachca_search_chats`.

«Давай» covers the plan and its defaults. Rights, the upload to the working app, opening to colleagues and secrets are asked each at its own moment.

## Ask

A question earns its place only if the answer changes the data, the rights or the messages.

| Ask                                                                                         | When                                                                                                                                                 | Default                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What one record is                                                                          | It cannot be guessed: a day or a week of duty, a request with a sum or without                                                                       | The simpler one                                                                                                                                                                                                                  |
| Who changes records and settings                                                            | Always worth a line                                                                                                                                  | Each their own, the owner and administrators the rest                                                                                                                                                                            |
| Who approves, and for whom: one chosen employee or whoever of a group (guards, IT) is first | Something is approved                                                                                                                                | One, chosen by the applicant from a list an administrator keeps in the app: `docs-requests` works so. For a group change every place that reads `request.approver` (`ask`, `settle`, `inbox`, `sent`, the summary, the reminder) |
| Messages: to whom or to which channel, about what, when                                     | The task names them or clearly needs them                                                                                                            | None                                                                                                                                                                                                                             |
| Who must not see it                                                                         | Money, health, leave, assessment. Add the fact: whoever manages the app can read any of its records (the author, for an open app administrators too) | Everyone the app is open to sees all but personal entries                                                                                                                                                                        |
| An outside service: its name and the address of its API documentation                       | The task names one. The key is never asked for                                                                                                       | None                                                                                                                                                                                                                             |

More than three left means the task is wide for a first version: offer the first version and list what comes after it.

## Assume

Take in silence, name only what may surprise.

- Name: one or two words of the task, an emoji for the icon, a Latin folder name.
- Language of the screens: the person's. Colleagues are addressed as «вы», names instead of ids, dates the way they write them.
- Time zone: the person's, one for the team. Say it when there is a message at a set hour.
- Employees' names come from Pachca: the bot's right to read the list of employees, a line to expect in the list of rights.
- Guests are not let in: the ready apps refuse them.
- Nothing on behalf of employees, so nobody meets a consent screen.
- The copy first, seen only by the person. The working app stays closed until they say to whom to open it.
- No questions about the framework, the database, hosting or sign-in.

## Worked example: «сделай нам график дежурств»

```text
Сделаю приложение «Дежурства»: сверху «Сегодня дежурит …», ниже календарь на месяц,
у каждого дежурного своя строка, в ней закрашены его дни. Коллеги открывают его
в Пачке на компьютере и на телефоне. За основу возьму готовый календарь отпусков:
он уже выглядит как Пачка и работает во весь экран, в сайдбаре рядом с чатом
и в мобильном приложении Пачки.

Три вопроса. Напишите «давай», и сделаю как в скобках.
1. Дежурят по дням или по неделям? (по рабочим дням, один сотрудник)
2. Кто меняет график? (владелец и администраторы, остальные смотрят)
3. Писать утром в канал, кто дежурит? (да, по будням в 9:00 по Москве, канал назовёте командой боту)

Вид: в дизайн-системе Пачки (рекомендую, приложение будет выглядеть её частью)
или в вашем стиле? Если в вашем, пришлите цвета, шрифт, логотип или картинку.

Дальше соберу и загружу копию для проверки. Её увидите только вы: дам ссылку и скажу,
что посмотреть. Коллегам открою после вашего «да».

От вас понадобится войти в Пачку одной командой в терминале (дам её), прочитать
и подтвердить список прав, добавить бота в канал.
```

The section is not enabled yet, the last paragraph becomes: «Раздел «Приложения» включают пространству по запросу: pachca.com/custom-apps. Соберу и проверю сейчас, загружу, как только доступ откроют».

The replies: «давай» → build by the defaults. A partial answer → take it, defaults for the rest, go on. A new wish from «Чего приложение не умеет» → the replacement from that row, in one line.

What the plan turns into:

1. `--from vacations`, whole, with its three tables. `add` takes `owner` as an argument, starts with `admin(ctx.actor)` and looks for an overlap by the index `by_month`, with anyone's record. `remove` is for administrators too. «Сегодня дежурит» is a `Stat` above the month.
2. From `requests`, taken by `npm pack` as in step 3 of the skill and never over your own files: the function `admin` into your `server/lib/access.ts`, `shared/dates.ts` under the name `shared/clock.ts`, `server/digest.ts` with the import from `../shared/clock` and `HOUR_OF_DIGEST = 9`, the samples of `digest` into your `preview.ts`.
3. Whom to assign: `server/approvers.ts`, `server/lib/people.ts`, the table `approvers` and the card «Кто согласует» of its settings screen as the list of those on duty (`people` holds only those who have opened the app). `add` there also runs `internal.people.save`, so that the calendar knows the names.
4. Tables `digests` as in `docs-requests` and `settings: defineTable({ chat: v.number() })`: the channel lives apart, because the switch recreates the row of `digests`. The handler of `message.new` saves `event.chat_id` from a command written in the channel, not in a thread.
5. `post` reads the channel and today's duty (the rows of this month by `by_month`) and writes one message, `waiting` goes away. A `Switch` in a `SettingsRow` of the settings screen calls `toggle`. The settings screen needs the router of [screens.md](screens.md): the calendar gets a tab, the settings another.
6. Rights, each declared by the function that uses it: `pachca: { bot: ["users:read"] }` in the actions that read names, `pachca: { bot: ["messages:create"] }` in `post`, and a handler `pachcaEvent("message.new", …)` with the mutation that saves the chat in its `calls`.

## More tasks, what changes

- «Заявки на отпуск, руководитель согласует кнопкой»: `docs-requests`. Ask who approves whom. Offer the calendar of `docs-vacations` as the second screen.
- «Реестр договоров»: `docs-screens`, its table and card, files up to 10 MB. Ask who sees the files: by default the owner, administrators and the one responsible. The reminder before the end comes from the daily chain of `server/digest.ts` in `docs-requests` and a table of its own, `reminders: defineTable({ item: v.id("items"), on: v.string() }).index("by_on", ["on"])`: the mutation that sets the date writes the row, `remove` deletes it with the contract (with `v.id` deleting the contract is never refused with `ref_in_use`). An index query takes only equalities but returns rows sorted by its fields: the morning query reads `withIndex("by_on").order("asc").take(100)` and stops at the first `on` later than `today()` of `shared/dates.ts`, so a date that fell on a weekend comes on Monday. The bot writes about these contracts, then a mutation deletes their rows. A job per contract will not do: one set more than a year ahead is refused together with the record.
- «Сводка по заявкам для руководителя»: `docs-screens`, its `src/screens/Numbers.tsx` grows. On top `Stat` with `trend`, below a `Card` per chart: `BarChart` of the sums by month, `stacked` by department, `LineChart` of new requests by day, `DonutChart` of the shares. A record keeps its `month` with an index, the query reads the period by it and returns the sums, not the records. Ask who sees the money: by default the owner and administrators, the query refuses the others and the tab is hidden from them.
- «Бронь переговорок»: `docs-screens` with `CalendarWeek` as in step 3 of the skill. Ask which rooms and hours: by default a list of rooms an administrator keeps on the settings screen and 8:00–20:00 (`hours`). The author and administrators change or cancel a booking. The person's check adds two steps: book the same time twice and see the refusal, open the sidebar and see one day instead of the week.
- «Статусы заказов из нашей системы»: ask for the API documentation. The host goes into the list of rights, the person enters the key by a ready command, in the copy and in the working app separately.

## The first screen

- It answers the question colleagues come with, without a click: who is on duty today, what waits for me, where my request is.
- One main action per screen, a `Button variant="primary"` on the right of `Toolbar` (on a calendar screen in the calendar's `actions`), worded as a verb or a noun («Подать заявку», «Заявка»). Filters on the left. One rare action of a record is an `IconButton` on its card, several go into a `Menu` behind an `IconButton` with `icon="ellipsis"`. The way back is a `ghost` button to the section.
- A form asks only what the app cannot know: the author and the time come by themselves.
- Different roles see the same screen with fewer actions. Settings live on their own screen. The server checks anyway.
- Colour carries one meaning everywhere, the tone of `Tag`: waiting `yellow`, in progress `blue`, done `green`, refused `red`. Texts as in Pachca: short, no ids or codes, an error says what happened and what to do next.

## Read by code and by snapshots before showing

You see no Pachca window, and you do not need one for this list:

- Every screen has four states. Loading: the `undefined` of `useQuery` goes into `List`, `Table` or `Board` as it is, a screen of one record returns `<Loading />`. Empty: `Empty` with the first action. Error: `ErrorScreen` in the router. Records. Plus «нельзя по роли» where a role decides: `Empty` with `icon="lock"`.
- Every function called from a screen starts with the check of `ctx.actor`, and a write checks the owner or the role again.
- Screens import from `@pachca/app-react/ui` only. No `src/ui` folder, no `src/errors.ts`, no rule on a tag in `src/styles.css`. Own markup only where no component fits, with own classes and colours by `--pachca-*`.
- No `try`/`catch` around a call and no busy flag: a handler returns the promise, a form shows the refusal itself. Deleting asks `confirm` first.
- Icon buttons are `IconButton` with `label`. A list that grows is read in parts: a query with `limit` reads `take(limit + 1)`, the screen shows `LoadMore`, as in the List of [screens.md](screens.md#list).
- Nothing the employee needs lives only in a `Tooltip` or the hint of an `IconButton`: a touch on a phone does not open them. A shortcut shown with `Kbd` only repeats a button, and an action on hover, right click or drag also gets a button or a `Menu` item: a phone has no keyboard shortcuts, hover, right click or drag. Own markup that holds 350 pixels holds a phone too.
- The samples of `preview.ts` cover what breaks a layout: a long surname first, an empty comment, a long text, zero records, a record of another employee. A dashboard gets several months and one with zero, a calendar two events at the same hour and one over several days. Dates around today come from `day()`. The states are shots of their own: empty with `[]`, loading with `pending`, a refusal with `fail`, another role with `actor`.

Then `npx pachca-app preview --shots` until exit 0, and the PNGs of every changed screen, at least `panel` and `phone`: the sidebar width, the dark theme and touch on a phone are on them. What snapshots cannot show (the functions with real data, the bot, Pachca around the app, the real phone) the person looks at in the copy.

## The person's check

```text
Копия готова: <ссылка>. Открыть её можете только вы, данные в ней отдельные.

1. В настройках добавьте себя в список дежурных. Нажмите «Дежурство», выберите себя
   и завтрашний день: вы появитесь в календаре.
2. Выберите тот же день ещё раз: приложение откажет и объяснит почему.
3. Переключите месяц стрелкой: записи на месте.
4. На компьютере откройте приложение в сайдбаре рядом с чатом
   (кнопка «Открыть в боковой панели» в шапке) и в тёмной теме Пачки.
5. Пришлите ссылку себе в личный чат Пачки и нажмите её с телефона: копия откроется
   во весь экран в мобильном приложении Пачки.

Что поменять: что видно сразу, слова на кнопках, кто что может? Если что-то выглядит
не так, пришлите скриншот.
```

Say what the copy does not show: the records and the bot of the working app. The author is an owner or administrator and passes checks others do not, so before opening ask for a look by a colleague of an ordinary role: after the yes the owner or an administrator adds them to the copy's default audience (`pachca_update_app_access` with the copy's id), and you send them the link.
