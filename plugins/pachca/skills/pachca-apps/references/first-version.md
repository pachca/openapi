# The first version: what to ask, what to assume, what to show

## The first answer

One message, readable in half a minute, in this order:

1. What they get: the name, the main screen, who sees and who changes.
2. Which ready app it starts from and what changes in it.
3. At most three questions, each with its default in the same line.
4. The look: Pachca's design system (recommended) or their own style. For a game or another app whose point is its own picture there is no question: the line says it gets its own interface.
5. What happens next: the app goes into Pachca open only to them, and after their check you open it to the people named.
6. What is needed from them.

While the answer is on its way do what can be undone: read the pages, check Node.js, the CLI and the sign-in. The person's name and time zone come from the server instructions or `pachca_get_my_card`, the chat they mean from `pachca_search_chats`.

«Давай» covers the plan and its defaults. It covers the upload too: the app is open only to its author. Rights, opening to colleagues and secrets are asked each at its own moment.

## Ask

A question earns its place only if the answer changes the data, the rights or the messages.

| Ask | When | Default |
| --- | --- | --- |
| Who will use it: everyone, a department, a chat, named people. It says whom to open the app to after the check | Always worth a line | Everyone, opened after the person's yes |
| What one record is | It cannot be guessed: a day or a week of duty, a request with a sum or without | The simpler one |
| Who changes records and settings | Always worth a line. Somebody who is not an administrator keeps them (an office manager, HR, a duty officer): say that they get an audience of their own, whose members are named once after the upload | Each their own, the owner and administrators the rest |
| Who approves, and for whom: one chosen employee or whoever of a group (guards, IT) is first | Something is approved | An administrator sets the approvers of each kind of request and their order in the settings: in turn, all at once, or whoever answers first. `docs-requests` works so, and a request without a kind names its approvers itself |
| Messages: to whom or to which channel, about what, when | The task names them or clearly needs them | None |
| Who must not see it | Money, health, leave, assessment. Add the fact: whoever manages the app can read any of its records (the owner and administrators of the workspace) | Everyone the app is open to sees all but personal entries |
| An outside service: its name and the address of its API documentation | The task names one. The key is never asked for | None |
| Whether the site or the service can sign its request (HMAC-SHA256 of the body in a header) | Records come from outside: a form on a site, a CRM. «It can send a webhook» usually means a plain POST, which the platform refuses without a signature or a fixed IP address | Signed, the person passes the question to the site's developer. No signature and no fixed address: a separate bot with an incoming webhook writes to the chat, and the app takes the record from `message.new` (<https://dev.pachca.com/guides/apps/webhooks.md>) |

More than three left means the task is wide for a first version: offer the first version and list what comes after it.

## Assume

Take in silence, name only what may surprise.

- Name: one or two words of the task, a Latin folder name. Icon: an emoji of the task on a coloured background, a picture you prepare and the person uploads ([icon.md](icon.md)).
- Language of the screens: the person's. Colleagues are addressed as «вы», names instead of ids, dates the way they write them.
- Time zone: the person's, one for the team. Say it when there is a message at a set hour.
- Employees' names come from Pachca: the bot's right to read the list of employees, a line to expect in the list of rights.
- Guests are not let in: the ready apps refuse them.
- Nothing on behalf of employees, so nobody meets a consent screen. «Опросы» and «Доска» post to a chat on the employee's behalf: keep that only if the team needs it, and say that each employee will be asked once.
- No copy for the first version: the new app itself is seen only by the person until they say to whom to open it.
- No questions about the framework, the database, hosting or sign-in.

## Worked example: «сделай нам график дежурств»

```text
Сделаю приложение «Дежурства»: сверху «Сегодня дежурит …», ниже календарь на месяц,
в каждом дне имя дежурного, ваши дни выделены цветом. Коллеги открывают его
в Пачке на компьютере и на телефоне. За основу возьму готовый календарь отпусков:
он уже выглядит как Пачка и работает во весь экран, в сайдбаре рядом с чатом
и в мобильном приложении Пачки.

Три вопроса. Напишите «давай», и сделаю как в скобках.
1. Дежурят по дням или по неделям, и нужны ли выходные? (по рабочим дням, один сотрудник)
2. Кто меняет график? (владелец и администраторы, остальные смотрят)
3. Писать утром в канал, кто дежурит? (да, по будням в 9:00 по Москве, канал выберете в настройках)

Вид: в дизайн-системе Пачки (рекомендую, приложение будет выглядеть её частью)
или в вашем стиле? Если в вашем, пришлите цвета, шрифт, логотип или картинку.

Дальше соберу и загружу в Пачку. Сначала приложение откроете только вы: дам ссылку и скажу,
что посмотреть. Проверите, и открою всем сотрудникам. Если нужно не всем, напишите кому.

От вас понадобится войти в Пачку одной командой в терминале (дам её), прочитать
и подтвердить список прав, добавить бота в канал.
```

The section is not enabled yet, the last paragraph becomes: «Раздел «Приложения» включают пространству по запросу: pachca.com/custom-apps. Соберу и проверю сейчас, загружу, как только доступ откроют».

The replies: «давай» → build by the defaults. A partial answer → take it, defaults for the rest, go on. A new wish from «Чего приложение не умеет» → the replacement from that row, in one line.

What the plan turns into:

1. `--from vacations` without `server/statuses.ts`: it would mark the one on duty as away. With it go its jobs and `calls` in `server/vacations.ts`, the fields `job` and `statusSet`, and `status` of the kinds. One kind is left in `shared/kinds.ts`, «Дежурство», so the filter of kinds goes too. `add` and `update` take `owner` as an argument, start with `admin(ctx.actor)`, and `checkPeriod` looks for an overlap by the index `by_month`, with anyone's record. `remove` is for administrators too. The calendar loses `rows`, `tags` and the filters and shows a month (`views={["month"]}`), the `title` of an event is the name of the one on duty: in rows one person a day leaves a single bar a week, and on a phone only an avatar. «Сегодня дежурит» is a `Stat` above it.
2. From `requests`, taken by `npm pack` as in step 3 of the skill and never over your own files: the function `admin` into your `server/lib/access.ts`, `shared/dates.ts` under the name `shared/clock.ts`, `server/digest.ts` with the import from `../shared/clock` and `HOUR_OF_DIGEST = 9`, the samples of `digest` into your `preview.ts`.
3. Whom to assign: the employee list of `requests`. Its `list`, `refresh`, `sync` and `save` from `server/people.ts` and the table `syncs` replace `hello` and `save` of your `server/people.ts`, and `people` gets the fields `title` and `gone`: the table then holds the whole workspace, not only those who have opened the app, and `membersOf` reads it as before. The screen calls `refresh` where it called `hello`, and the form picks the person on duty with a `PeopleSelect` over `list`.
4. Tables `digests` as in `docs-requests` and `settings: defineTable({ chat: v.number() })`: the channel lives apart, because the switch recreates the row of `digests`. An administrator chooses the channel on the settings screen in a `Select` of the chats the bot is in: an action with `admin(ctx.actor)` returns `ctx.pachca.bot.chats.listChats`, a mutation saves the choice. A command in a chat would let any of its members move the messages.
5. `post` reads the channel and today's duty (the rows of this month by `by_month`) and writes one message, `waiting` goes away. A `Switch` in a `SettingsRow` of the settings screen calls `toggle`. The settings screen needs the router of `pachca-apps-design`: the calendar gets a tab, the settings another.
6. Rights, each declared by the function that uses it: `pachca: { bot: ["users:read"] }` in the actions that read names, `pachca: { bot: ["messages:create"] }` in `post`, `pachca: { bot: ["chats:read"] }` in the action that lists the chats.

## More tasks, what changes

- «Чтобы могли меняться сменами»: a table `swaps` (`day`, `from`, `to`, optional `theirDay`, `state`, indexes `["to", "state"]` and `["from", "state"]`) and a section «Обмены» with a `Card` per offer: «Принять» and «Отклонить» in its `actions`, «Отозвать» on one's own. The mutation of an offer checks that the day is the caller's and not past. The one that accepts reads both days again and changes them together; if the schedule has changed meanwhile, it closes the offer and says so. The bot writes to the other side each time. Ask whether an administrator must approve: by default the colleague's consent is enough.
- «Заявки на отпуск, руководитель согласует кнопкой»: `docs-requests`. Ask who approves which kind of request and in what order. Offer the calendar of `docs-vacations` as the second screen.
- «Рассылка сотрудникам, сначала её согласуют»: the template, the tables and functions of <https://dev.pachca.com/guides/apps/recipes.md#rassylka-s-soglasovaniem>. The author writes the text and picks the recipients, an employee of the function audience `approvers` allows the sending, and any change of the text or the list asks for a new decision. Ask who approves: the audience starts empty, so nobody can approve until it is set after the first upload. `list` gives the author their own mailings and an approver those that wait for a decision, `stopped` ones too: three failures in a row stop the sending, and the approver goes on with the same `decide`. The screen shows how many got the message, how many were refused and whose outcome is unknown (`sending` when the mailing itself is not): never send to those again by code, an employee records with `resolve` whether it arrived.
- «Реестр договоров»: the template, its list becomes a table and its record panel the card of a contract, files up to 10 MB. Ask who sees the files: by default the owner, administrators and the one responsible. The reminder before the end comes from the daily chain of `server/digest.ts` in `docs-requests` and a table of its own, `reminders: defineTable({ item: v.id("items"), on: v.string() }).index("by_on", ["on"])`: the mutation that sets the date writes the row, `remove` deletes it with the contract (with `v.id` deleting the contract is never refused with `ref_in_use`). An index query takes only equalities but returns rows sorted by its fields: the morning query reads `withIndex("by_on").order("asc").take(100)` and stops at the first `on` later than `today()` of `shared/dates.ts`, so a date that fell on a weekend comes on Monday. Two reminders (a month and a week before) are two rows, each with its own `on`; a day already passed gets no row, and a changed date replaces the rows of this contract. The bot writes about these contracts, then a mutation deletes their rows. «Выгрузить в Excel» → «Скачать» of <https://dev.pachca.com/guides/apps/files.md#skachat>. A job per contract will not do: one set more than a year ahead is refused together with the record.
- «Сводка по заявкам для руководителя»: `docs-requests` with one more screen and its tab: the key figures on top, a chart per question below (which chart → `pachca-apps-design`). A record keeps its `month` with an index, the query reads the period by it and returns the sums, not the records. Ask who sees the money: by default the owner and administrators, the query refuses the others and the tab is hidden from them.
- «Бронь переговорок»: the template with a calendar of the week as in step 3 of the skill. Ask which rooms and hours: by default a list of rooms an administrator keeps on the settings screen and 8:00–20:00 (`hours`). The author and administrators change or cancel a booking. The person's check adds two steps: book the same time twice and see the refusal, open the sidebar and see one day instead of the week.
- «Статусы заказов из нашей системы»: ask for the API documentation. The host goes into the list of rights, the person enters the key by a ready command. Employees see the records of a table of yours, not the answer of the service: the screen opens at once and survives its outage.
- «Сводка продаж из CRM», any numbers from an outside service: the template with the block `Dashboard`. An hourly schedule (a `cron` with `every: { hours: 1 }` that runs an `internalAction` with the `connection` in `fetch`; «Повторять по расписанию» at <https://dev.pachca.com/guides/apps/jobs.md>) asks for what changed since the last success and writes it by the id of the service in portions of about 50, page by page, the rest in the next run. A failure leaves the old numbers and the mark, and the screen shows when they were fresh. The query sums the records of the period in code, up to a few thousand; more, or years of history: a row of totals per week that the same refresh rewrites. The digest to a chat is a `cron` of its own that runs a function without the outside host. Ask which deal counts as a sale and by which date. No documentation yet: take a likely shape of the answer, keep the parsing in one file and say so before the upload.
- «Каждое утро присылать мне мои задачи», «отправить моё сообщение завтра в девять», anything that needs the data or the name of one employee while the app is closed: a personal schedule, `ctx.scheduler.create` with `as: "user"`, for one moment `at` instead of `cron` («Личное расписание» and «Один запуск» at <https://dev.pachca.com/guides/apps/jobs.md>). Each employee turns it on for themselves on the screen: a bot command, a webhook or a `cron` cannot do it for them. The function declares `pachca: { user }`, so everyone meets the consent screen once and guests cannot open the app: say so before you build it. Give the schedule a clear `title`, the employee sees it in the personal settings of Pachca and can switch it off there, and show the paused state on the screen.
- «Ответы нейросети по нашей базе», text that a model writes for seconds: a mutation writes the question with an empty answer and queues an `internalAction` with the `connection` of the model in `fetch`. It reads `res.body` in parts and saves the text once a second, so the screen shows the answer growing; the code with the parsing of `text/event-stream` is «Ответ по частям» at <https://dev.pachca.com/guides/apps/services.md>. Give the job a `timeout`, 300 for example: without it the answer ends after 30 seconds. Keep what has arrived with the mark that it is cut, and give a button to ask again. Tell the person that the questions leave Pachca for the service of the model.
- «Помощник, который сам найдёт нужные заявки и напишет исполнителям», the model picks the data or prepares actions: the loop with tools on Vercel AI SDK or TanStack AI, its tables and functions as at <https://dev.pachca.com/guides/apps/assistant.md>. The answer runs in the name of the employee, so a closed access stops it halfway. Tools over the Pachca API and over other apps are ready in `@pachca/app-sdk/tools/pachca` and `_generated/app-tools`: do not describe them by hand. A tool reads only what the one who asked may see: the code sets the owner, never the model. A tool does nothing outside by itself: it writes a draft, the employee sees its text and recipient on the screen and allows the action, and a change of either asks for a new decision. Keep the limits of the page (steps, tokens, attempts a day) and tell the person the most a day can cost. Ask which service of the model and which data it may see: all that the tools return goes there.
- «Пусть нейросеть проверяет наши pull request», «каждое утро пересказывай мне мои задачи», «спрашивать у бота цифры из Metabase», the model starts without a screen: the same loop from a webhook, a personal schedule or a message to the bot, the three ready scenarios at <https://dev.pachca.com/guides/apps/assistant-scenarios.md>. Take one and delete the rest with their tables. Ask whose rights each step uses: a review needs a token for one repository, a digest the employee turns on for themselves, a query to the data runs in the name of the one who pressed the button after reading it. Code publishes the result, the model has no tool for that. In a chat the bot answers when it is called by name, never to other bots, and shows the answer to the whole thread only after the one who asked allows it. Questions about data need a second app that holds the key of Metabase and opens its functions to the assistant: search the apps of the workspace for one, and if there is none, make it first from the same page. The key sees one database as a user who can only read, and an administrator fills the audience of both apps. A review is published by the owner of the token: suggest a separate GitHub account. Tell the person what goes to the service of the model.

## Read by code and by snapshots before showing

You see no Pachca window, and you do not need one for this list:

- The screens pass «The first screen» and «Before showing» of `pachca-apps-design`: four states, components only, one main button, nothing only on hover.
- Every function called from a screen starts with the check of `ctx.actor`, and a write checks the owner or the role again.
- A list that grows is read in parts: a query with `limit` reads `take(limit + 1)` and tells the screen whether there is more.
- The samples of `preview.ts` cover what breaks a layout: a long surname first, an empty comment, a long text, zero records, a record of another employee. A dashboard gets several months and one with zero, a calendar two events at the same hour and one over several days. Dates around today come from `day()`. The states are shots of their own: empty with `[]`, loading with `pending`, a refusal with `fail`, another role with `actor`.

Then `npx pachca-app preview --shots` until exit 0, and the PNGs of every changed screen, at least `panel` and `phone`: the sidebar width, the dark theme and touch on a phone are on them. What snapshots cannot show (the functions with real data, the bot, Pachca around the app, the real phone) the person looks at in the uploaded app.

## The person's check

```text
Приложение загружено: <ссылка>. Пока его открываете только вы.

1. Нажмите «Назначить», выберите себя и завтрашний день: ваше имя появится в календаре.
2. Назначьте на тот же день коллегу: приложение откажет и объяснит почему.
3. Переключите месяц стрелкой: записи на месте.
4. На компьютере откройте приложение в сайдбаре рядом с чатом
   («Открыть в боковой панели» в меню кнопки с иконкой приложения справа вверху)
   и в тёмной теме Пачки.
5. Пришлите ссылку себе в личный чат Пачки и нажмите её с телефона: приложение откроется
   во весь экран в мобильном приложении Пачки.

Что поменять: что видно сразу, слова на кнопках, кто что может? Если что-то выглядит
не так, пришлите скриншот. Всё в порядке? Тогда открою всем сотрудникам
и покажу в «Обзоре», коллеги по ссылке сейчас видят «Нет доступа к приложению».
```

The author is an owner or administrator and passes checks others do not. Where a role decides much, offer to open the app first to one colleague of an ordinary role and to the rest after their look.
