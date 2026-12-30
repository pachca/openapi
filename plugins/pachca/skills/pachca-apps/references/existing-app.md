# An app that already exists

## Find the app and the folder

1. The id is in the link: `https://app.pachca.com/app/<id>`, or `app_id=<id>` for the sidebar. By name: `pachca_list_apps` (`pachca apps list`). A copy carries its mode in brackets, «Дежурства (staging)».
2. The folder is the one whose `.pachca-app.json` holds this id. Compare its version with `version` of `pachca_get_app`: equal → work here; the app is ahead → «Someone else's version» below, before touching the code.
3. No folder anywhere: take the sources of the current version into a new one. `AGENTS.md` with the notes comes back, `.env*` and files that are not part of the build do not.

   ```bash
   npx -p @pachca/app-sdk pachca-app pull duty-new --app <id>
   ```

   The id of a copy («… (staging)» in its name): add `--mode staging`, otherwise the folder takes it for the working app.

   This folder knows only the app it was taken from: after the working app's id the next `ship --mode staging` in it makes a new copy with its own base, bot and consent. Say so before uploading.

4. Any app is managed by the owner, the administrators and employees with the right `apps:manage_others`, an app of one's own also by an author with `apps:write`. The sign-in is none of these: say who is needed.
5. Read the folder's `AGENTS.md`, «Заметки этого приложения» first.

## A change: «добавь фильтр», «поменяй тексты»

- Repeat the change in one line and say whether a question will come. The list of rights is built from the declarations of all functions, the connections, the connectors, `browser.ts` and `device.ts`: any change of them other than `docs` and order brings it to the one who uploads. A right added to `pachca: { user }` asks every employee the function is open to, at the next opening or when they turn to the bot; a removed one is taken away by itself and asks nobody. A device in `device.ts` is asked for later, by Pachca's own window when the screen first uses it. Screens, the schema and code that keeps the declarations ask nobody. A changed `host` of a connection drops its key: the person enters it again.
- The shots first (`npx pachca-app preview --shots` until exit 0, the PNGs of changed screens), then `npx pachca-app ship` into the app itself: the request was the yes, say in the line above that it goes live at once. There is one live version, and an error is corrected by the next one. A copy first only in the cases of «The copy» in the skill: records deleted or rewritten, other messages of the bot or data for an outside service, a rebuilt main screen, or the person asks. An app without `preview.ts` gets one first, with samples of the queries its screens call (the template's `AGENTS.md`, «Проверка и отладка»). Add `.preview/` to `.gitignore` if it is missing.
- `ship` refuses with `manifest_invalid`: the list under its text names the function, the field and the reason. Repair them, run `check` and upload again. When `check` passes and the upload still refuses, the platform's rules are newer than the SDK in the folder: update both packages (`npm install @pachca/app-sdk@latest @pachca/app-react@latest`), run `check` and upload again.
- «Чтобы наш скрипт мог ставить дежурного», a function called by a script or another agent through the Pachca API, MCP or `pachca app-functions call`: give it `callers: { ui: true, api: true }`, a clear `docs`, `args` with hints (`v.string().describe("YYYY-MM-DD")`) and a required `returns`. The token needs `app_functions:read` for a `query` and `app_functions:use` for the rest: <https://dev.pachca.com/guides/apps/external-api.md>.
- «Возьми продажи из приложения „Отчёты“», «пусть заявка создаёт задачу в таск-трекере»: declare the other app in the root `apps.ts` using `app` from `@pachca/app-sdk/server`. For example, export `reportsApp` and import it from `../apps` in a handler. List the methods by reference, `apps: { user: [reportsApp.sales.month] }` (or `bot`), and call them through `ctx.apps(reportsApp).user.sales.month(args)`. A `job` of the other app is awaited from a job of yours: `return ctx.job.call(ctx.apps(reportsApp).bot.sales.refresh, args)`. Run `npx pachca-app check` to refresh the types and check access. The target must expose each method with `callers: { api: true }`. Employees use their own access. A calling bot needs explicit access to the app and the method. Show the suggested audience updates to the person and run them only with approval. Publication requires an online check, including bot access on the first upload. See <https://dev.pachca.com/guides/apps/app-calls.md>.
- Jobs that wait go on by the new version. Before the upload `ship` names those it will end («Очередь»: the function, the step, how many): say it to the person and, if they matter, keep the old job or step for one more version. How: <https://dev.pachca.com/guides/apps/versions.md>, «Задания, которые ждут».
- An upload stops the windows colleagues have open: a bar offers **Перезагрузить**, nothing is saved from there any more, and unsaved input can only be copied before pressing it. Gather edits into one upload and offer a quiet hour.
- After the upload: commit with `.pachca-app.json`, one line on what changed, a post to colleagues only if they must act or will be surprised.
- «Сделай в нашем стиле», «верни как в Пачке», «сделай удобным на телефоне»: the screens and the look → `pachca-apps-design`. The way to colleagues stays the one above. A whole new look is worth a copy: the person compares the two.
- «Покажи опрос прямо в чате», «согласовывать бы не выходя из чата», «добавь виджет»: a `widget` function and the field `widget` on the bot's message about the record, the way above. Its blocks go into `shared/`, its sample into `widgets` of `preview.ts`, the shots show the card in both widths: <https://dev.pachca.com/guides/apps/widgets.md>. A message sent before keeps its text without a widget: give it one by editing the message with `widget`.
- «Верни как было»: the previous code goes up as the next version, «Вернуть прежний код» at <https://dev.pachca.com/guides/apps/versions.md>. The records stay as they are. No history: say it and repair forward.

## A new field, and records that already exist

- The question to the person is about the old records: «В 40 старых заявках срока нет. Оставить пустым или поставить всем …?» By default leave empty, the screen shows «не указан».
- An optional field is one version. Required for old records, a rename or another type is several, with a transfer by a button: tell them the number of steps and at which one they press. The steps: <https://dev.pachca.com/guides/apps/migrations.md>.
- The copy has its own records, so its upload passing does not prove that the working app's data fit. A refusal there changes nothing for colleagues.
- Data has no undo and no export command, and an earlier version of the code brings none of it back. Before a function that deletes or rewrites records of the working app: say how many and which, offer to take them out first (the screen builds a file, or the bot sends it), try it in the copy, wait for a yes, and let the person start it from a button that checks the role.

## A colleague cannot open it

Ask for one thing: a screenshot of what is written instead of the app, the link they pressed and where they opened it. Check `listed` and `version` yourself, and who is in the default audience with `pachca_get_app_access` (`pachca apps get-access <id>`).

| What they see | What it is |
| --- | --- |
| Opened outside Pachca: Outlook, the app's own address in a browser tab | Apps open only inside Pachca: on a computer in the browser signed in to it or in the desktop app, on a phone in the Pachca app for iOS or Android. A link to the app in a Pachca chat opens it there |
| «Нет доступа к приложению» | First compare the id in the link with the working app: a link to the copy shows this too, send the right one. Otherwise they are not in the default audience: add a rule with `pachca_update_app_access`, keeping the rules already there (the list is replaced whole), whom to add is the person's answer |
| «Приложение ещё не загружено» | The first upload stopped at consent |
| «Приложение не найдено» | Deleted, or another workspace |
| «Приложение устарело» | Update the SDK in the folder and upload |
| «Обновите Пачку» instead of the app, or the bar «Эта функция недоступна в вашей версии Пачки» | This Pachca is older than the app needs: on a phone update the Pachca app, on a computer press **Обновить страницу**. «Обновите WebView» on Android: update WebView |
| No **Приложения** in the menu | The section is not enabled in that workspace. On a computer the window may be narrow: the link works there. On a phone look in the section **Приложения** of the Pachca app |
| A refusal in the app's own words | The role check in its code: see whether it is intended. The ready apps refuse guests |
| «Бот не обработал ваше сообщение» in a chat, or the window «Разрешить доступ приложению» after a press | This action needs rights the employee has not given yet. They press **Разрешить** and repeat the action: the earlier message or press is not carried out |
| «Не удалось открыть приложение» each time after **Разрешить** | The app has `pachca.user`, and their role cannot give these rights: a guest none of them, a multi-guest depending on the rights. Trying again does not help |
| The camera, the microphone or the location does not work | The employee refused: a refusal with **Запомнить выбор** comes back without a window. On a phone devices may not open yet. The screen needs another way: a file, an address typed in. <https://dev.pachca.com/guides/apps/interface.md>, «Отказ и отключение» |
| The same once, or without a consent question | A lost connection or a failure: **Попробовать снова** |

Every label with its action: <https://dev.pachca.com/guides/apps/use.md>, causes for the author: <https://dev.pachca.com/guides/apps/debugging.md>.

## Who may do what

The default audience decides who opens the app. Inside it every function is open to all of them, unless the code gives it an audience of its own or checks the role.

- «Открой ещё отделу», «убери Анну»: the default audience. Read the rules with `pachca_get_app_access`, change them and send the whole list back with `pachca_update_app_access`. The person can do it themselves on the tab **Доступ** of the app in **Интеграции** > **Приложения**. Whoever leaves it loses the app, their records stay. Rules by `tags`, `chats` and `roles` follow the workspace by themselves: a new member of the department's chat gets the app without you.
- «Пусть согласовывают только бухгалтеры»: the audience of a function, if the code declares one: `pachca_list_app_audiences`, then `pachca_update_app_audience`, no upload. Every member's open app asks for a restart. No such audience in the code: it is a change of the code and of the list of rights, the way above.
- «Сделай Анну администратором приложения»: an app has no administrators of its own. Uploads, secrets, the log and access belong to those who manage it: the owner, administrators, an employee with the right «Управлять всеми приложениями» (`apps:manage_others`) and the author with `apps:write` (→ `pachca-admin` for a role or a right); roles inside the app are its code and its audiences.
- A refusal with the code `platform_not_in_audience`: the employee is in none of the function's audiences, or nobody has filled it after the upload.
- What each change gives and takes away, and whose open app restarts: «Что даёт и отнимает доступ» at <https://dev.pachca.com/guides/apps/access.md>.

## A wrong screen or wrong data

- Ask once: a screenshot, what they did before, what they expected, where the app was shown: full screen or in the sidebar of Pachca on a computer, or in the Pachca mobile app. The address tells the copy from the working app.
- The log has jobs, events, network and what the browser blocked. An error of a function called from the screen is only on that screen: ask for its text and code. Codes: <https://dev.pachca.com/guides/apps/errors.md>.
- Name the cause with its proof (a place in the code, a log record, the output of a command), or say there is none yet.
- Separate a wrong screen from wrong data before changing anything.
- The screen looks broken: find what is drawn past the components (own markup, a rule on a tag in `src/styles.css`, a missing first line there) and rebuild it from the components → `pachca-apps-design`.
- The bot is silent: it must be in the chat (the author adds it), the current version must have a `pachcaEvent` function for the event, and where both bots sit the copy's may be the one that answers. Then the rest, in this order: whoever wrote is not in the default audience or not in the `audiences` of the handler (the log says «автору события недоступна …»); `match` does not fit, the most often a message without a mention where `addressing` lists only `direct`, `mention` and `reply` (an event no handler takes leaves no record in the log, all messages are the four values with `none`); it was another bot, which the app hears only when it is added to the audience by its id; the employee has not given the rights the handler asks for and saw a window about it.

## Someone else's version

- Exit code 7, or the app is ahead of the folder. Nothing is lost and nothing is uploaded: say that first. Who uploaded is in the log.
- Look in git first, then `pull` into a new folder and move the edits there: «Если версию загрузили без вас» at <https://dev.pachca.com/guides/apps/versions.md>. Show the person what both sides changed. Both changed the same thing → they decide between two variants in words.
- So that it does not repeat: one repository, `.pachca-app.json` committed after each upload, a copy for each developer under its own name.

## The working app broke, or someone saw what is not theirs

- Save the evidence first: `npx pachca-app logs -n 200` (or `pachca_list_app_logs`). The log keeps the last 200 records and is empty after the platform restarts.
- Choose with the person: a repair as the next version, or the previous code from git as a new version.
- A leak: offer to remove everyone from the default audience while it is repaired: save the rules from `pachca_get_app_access`, then `pachca_update_app_access` with `rules: []` (`pachca apps update-access <id> --rules '[]'`; in Pachca, tab **Доступ**: in the window **Кому открыто приложение** (**Изменить**, or **Только перечисленные** first) uncheck everyone and press **Закрыть всем**). The screen shuts for everyone removed, their access is reset, the bot stops hearing them, and their personal schedules (`as: "user"`) no longer run. The data stay. Webhooks and every schedule of the bot go on, those an employee started from a screen included, and in the ready apps that is almost all of them: pause them with `pachca_pause_app_schedule` or `pachca apps pause-schedule`. Administrators still manage the app and add people back. `--no-listed` only hides it from «Обзор» and closes nothing. Other brakes: pausing schedules, revoking consents, disconnecting a bot on the tab **Связи**, removing the bot from a chat.

## What apps the workspace has

- The list, `listed`, the log and deletion come from the tools, `pachca apps` commands and the API, so this works without a terminal. The owner and administrators see the same in Pachca, **Интеграции** > **Приложения**. Who opens each app: `pachca_get_app_access`, who is in the audiences of its functions: `pachca_list_app_audiences`. Read only, change nothing.
- The steps of the review are the prompt on <https://dev.pachca.com/guides/apps/admin.md>. The owner and administrators see every app of the workspace in the list, whatever `listed` and the default audience.
- Mark and offer an action for each: the author left or was demoted, an app whose default audience is still only its author while others need it, an unknown host in the log, a key not set, a forgotten copy (quotas are shared by the whole workspace), an app without a version.
- What one app can do and who starts it: with its folder (`pull` takes the sources) `npx pachca-app audit --html audit.html`, a page of entry points, calls and the way to every right.
- Consents employees gave and the audit log → `pachca-admin`. In the log an app shows only by the events of its bot: «Журнал аудита» at <https://dev.pachca.com/guides/apps/admin.md>.

## The author leaves

- An app cannot be handed over, and need not be: the owner and administrators manage it whatever happens to the author. Before demoting, suspending, making a guest or deleting an administrator find their apps by `created_by_id` in `pachca_list_apps`: the bots of these apps are added to chats only by the author, an app whose default audience is only the author opens for nobody else, and the author's personal schedules stop when the author loses the app. The schedules of the bot go on, whoever created them.
- What the author does while they are here and what is left when it is too late: «Если автор уйдёт» at <https://dev.pachca.com/guides/apps/access.md>. Make the list of apps, of chats their bots are in and of names of secrets.

## Close or delete

- Choose by what has to stop: «Как закрыть приложение» at <https://dev.pachca.com/guides/apps/admin.md>. Only deletion cannot be undone: offer closing first and say what it leaves running.
- Before deletion: the person asked for this app, you read it with `pachca_get_app` and named it, its id and whether it is the copy. They know that the base, files, secrets and the bot go, and that records are taken out beforehand by the app itself.
- With a terminal give `npx pachca-app delete` (the copy: `--mode staging`) for the person's own window: it clears the record in `.pachca-app.json` itself. Without one call `pachca_delete_app`, leave the program's confirmation on, and have that record removed by hand where the folder is. The person may also delete it in Pachca: **Удалить приложение** on the tab **Основное** of that app (the copy is its own row), typing its name. Check that it is gone (`pachca_get_app` answers not found), then remove by hand the record with that id and only it. Otherwise this file is edited only when the text of a refusal says so.
