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

4. Any app answers to the owner and administrators of the workspace, its author has no special rights. The sign-in is not an owner's or administrator's: say that one is needed.
5. Read the folder's `AGENTS.md`, «Заметки этого приложения» first.

## A change: «добавь фильтр», «поменяй тексты»

- Repeat the change in one line and say whether a question will come. The list of rights is built from the declarations of all functions, the connections, the connectors, `browser.ts` and `device.ts`: any change of them other than `docs` and order brings it to the one who uploads. A right added to `pachca: { user }` asks every employee at the next opening, a smaller set asks nobody. A device in `device.ts` is asked for later, by Pachca's own window when the screen first uses it. Screens, the schema and code that keeps the declarations ask nobody. A changed `host` of a connection drops its key: the person enters it again.
- The shots first (`npx pachca-app preview --shots` until exit 0, the PNGs of changed screens), then `npx pachca-app ship` into the app itself: the request was the yes, say in the line above that it goes live at once. There is one live version, and an error is corrected by the next one. A copy first only in the cases of «The copy» in the skill: records deleted or rewritten, other messages of the bot or data for an outside service, a rebuilt main screen, or the person asks. An app without `preview.ts` gets one first, with samples of the queries its screens call (the template's `AGENTS.md`, «Проверка и отладка»). Add `.preview/` to `.gitignore` if it is missing.
- An upload stops the windows colleagues have open: a bar offers **Перезагрузить**, nothing is saved from there any more, and unsaved input can only be copied before pressing it. Gather edits into one upload and offer a quiet hour.
- After the upload: commit with `.pachca-app.json`, one line on what changed, a post to colleagues only if they must act or will be surprised.
- «Сделай в нашем стиле», «верни как в Пачке», «сделай удобным на телефоне»: the screens and the look → `pachca-apps-design`. The way to colleagues stays the one above. A whole new look is worth a copy: the person compares the two.
- «Верни как было»: the previous code goes up as the next version, «Вернуть прежний код» at <https://dev.pachca.com/guides/apps/versions.md>. The records stay as they are. No history: say it and repair forward.

## A new field, and records that already exist

- The question to the person is about the old records: «В 40 старых заявках срока нет. Оставить пустым или поставить всем …?» By default leave empty, the screen shows «не указан».
- An optional field is one version. Required for old records, a rename or another type is several, with a transfer by a button: tell them the number of steps and at which one they press. The steps: <https://dev.pachca.com/guides/apps/migrations.md>.
- The copy has its own records, so its upload passing does not prove that the working app's data fit. A refusal there changes nothing for colleagues.
- Data has no undo and no export command, and an earlier version of the code brings none of it back. Before a function that deletes or rewrites records of the working app: say how many and which, offer to take them out first (the screen builds a file, or the bot sends it), try it in the copy, wait for a yes, and let the person start it from a button that checks the role.

## A colleague cannot open it

Ask for one thing: a screenshot of what is written instead of the app, the link they pressed and where they opened it. Check `listed` and `version` yourself, and who is in the default audience with `pachca_get_app_access` (`pachca apps get-access <id>`).

| What they see                                                                                 | What it is                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opened outside Pachca: Outlook, the app's own address in a browser tab                        | Apps open only inside Pachca: on a computer in the browser signed in to it or in the desktop app, on a phone in the Pachca app for iOS or Android. A link to the app in a Pachca chat opens it there                                                                                                       |
| «Нет доступа к приложению»                                                                    | First compare the id in the link with the working app: a link to the copy shows this too, send the right one. Otherwise they are not in the default audience: add a rule with `pachca_update_app_access`, keeping the rules already there (the list is replaced whole), whom to add is the person's answer |
| «Приложение ещё не загружено»                                                                 | The first upload stopped at consent                                                                                                                                                                                                                                                                        |
| «Приложение не найдено»                                                                       | Deleted, or another workspace                                                                                                                                                                                                                                                                              |
| «Приложение устарело»                                                                         | Update the SDK in the folder and upload                                                                                                                                                                                                                                                                    |
| «Обновите Пачку» instead of the app, or the bar «Эта функция недоступна в вашей версии Пачки» | This Pachca is older than the app needs: on a phone update the Pachca app, on a computer press **Обновить страницу**. «Обновите WebView» on Android: update WebView                                                                                                                                        |
| No **Приложения** in the menu                                                                 | The section is not enabled in that workspace. On a computer the window may be narrow: the link works there. On a phone look in the section **Приложения** of the Pachca app                                                                                                                                |
| A refusal in the app's own words                                                              | The role check in its code: see whether it is intended. The ready apps refuse guests                                                                                                                                                                                                                       |
| «Не удалось открыть приложение» each time after **Разрешить**                                 | The app has `pachca.user`, and their role cannot give these rights: a guest none of them, a multi-guest depending on the rights. Trying again does not help                                                                                                                                                |
| The camera, the microphone or the location does not work                                      | The employee refused: a refusal with **Запомнить выбор** comes back without a window. On a phone devices may not open yet. The screen needs another way: a file, an address typed in. <https://dev.pachca.com/guides/apps/declarations.md>, «Устройства»                                                   |
| The same once, or without a consent question                                                  | A lost connection or a failure: **Попробовать снова**                                                                                                                                                                                                                                                      |

Every label with its action: <https://dev.pachca.com/guides/apps/use.md>, causes for the author: <https://dev.pachca.com/guides/apps/debugging.md>.

## Who may do what

The default audience decides who opens the app. Inside it every function is open to all of them, unless the code gives it an audience of its own or checks the role.

- «Открой ещё отделу», «убери Анну»: the default audience. Read the rules with `pachca_get_app_access`, change them and send the whole list back with `pachca_update_app_access`. Whoever leaves it loses the app, their records stay. Rules by `tags`, `chats` and `roles` follow the workspace by themselves: a new member of the department's chat gets the app without you.
- «Пусть согласовывают только бухгалтеры»: the audience of a function, if the code declares one: `pachca_list_app_audiences`, then `pachca_update_app_audience`, no upload. Every member's open app asks for a restart. No such audience in the code: it is a change of the code and of the list of rights, the way above.
- «Сделай Анну администратором приложения»: an app has no administrators of its own. Uploads, secrets, the log and access belong to the owner and administrators of the workspace (→ `pachca-admin` for a role there); roles inside the app are its code and its audiences.
- A refusal with the code `not_in_audience`: the employee is in none of the function's audiences, or nobody has filled it after the upload.
- What each change gives and takes away, and whose open app restarts: «Что даёт и отнимает доступ» at <https://dev.pachca.com/guides/apps/access.md>.

## A wrong screen or wrong data

- Ask once: a screenshot, what they did before, what they expected, where the app was shown: full screen or in the sidebar of Pachca on a computer, or in the Pachca mobile app. The address tells the copy from the working app.
- The log has jobs, events, network and what the browser blocked. An error of a function called from the screen is only on that screen: ask for its text and code. Codes: <https://dev.pachca.com/guides/apps/errors.md>.
- Name the cause with its proof (a place in the code, a log record, the output of a command), or say there is none yet.
- Separate a wrong screen from wrong data before changing anything.
- The screen looks broken: find what is drawn past the components (own markup, a rule on a tag in `src/styles.css`, a missing first line there) and rebuild it from the components → `pachca-apps-design`.
- The bot is silent: it must be in the chat (the author adds it), the current version must have a `pachcaEvent` function for the event, and where both bots sit the copy's may be the one that answers.

## Someone else's version

- Exit code 7, or the app is ahead of the folder. Nothing is lost and nothing is uploaded: say that first. Who uploaded is in the log.
- Look in git first, then `pull` into a new folder and move the edits there: «Если версию загрузили без вас» at <https://dev.pachca.com/guides/apps/versions.md>. Show the person what both sides changed. Both changed the same thing → they decide between two variants in words.
- So that it does not repeat: one repository, `.pachca-app.json` committed after each upload, a copy for each developer under its own name.

## The working app broke, or someone saw what is not theirs

- Save the evidence first: `npx pachca-app logs -n 200` (or `pachca_list_app_logs`). The log keeps the last 200 records and is empty after the platform restarts.
- Choose with the person: a repair as the next version, or the previous code from git as a new version.
- A leak: offer to remove everyone from the default audience while it is repaired: save the rules from `pachca_get_app_access`, then `pachca_update_app_access` with `rules: []` (`pachca apps update-access <id> --rules '[]'`). The screen shuts for everyone removed, their access is reset, the data, the bot and the schedule stay, and administrators still manage the app and add people back. `--no-listed` only hides it from «Обзор» and closes nothing. Other brakes: revoking consents, removing the bot from a chat.

## What apps the workspace has

- The list, `listed`, the log and deletion come from the tools, `pachca apps` commands and the API, so this works without a terminal. Who opens each app: `pachca_get_app_access`, who is in the audiences of its functions: `pachca_list_app_audiences`. Read only, change nothing.
- The steps of the review are the prompt on <https://dev.pachca.com/guides/apps/admin.md>. The owner and administrators see every app of the workspace in the list, whatever `listed` and the default audience.
- Mark and offer an action for each: the author left or was demoted, an app whose default audience is still only its author while others need it, an unknown host in the log, a key not set, a forgotten copy (quotas are shared by the whole workspace), an app without a version.
- Consents employees gave and the audit log → `pachca-admin`. In the log an app shows only by the events of its bot: «Журнал аудита» at <https://dev.pachca.com/guides/apps/admin.md>.

## The author leaves

- An app cannot be handed over, and need not be: the owner and administrators manage it whatever happens to the author. Before demoting, suspending, making a guest or deleting an administrator find their apps by `created_by_id` in `pachca_list_apps`: the bots of these apps are added to chats only by the author, and an app whose default audience is only the author opens for nobody else.
- What the author does while they are here and what is left when it is too late: «Если автор уйдёт» at <https://dev.pachca.com/guides/apps/access.md>. Make the list of apps, of chats their bots are in and of names of secrets.

## Close or delete

- Choose by what has to stop: «Как закрыть приложение» at <https://dev.pachca.com/guides/apps/admin.md>. Only deletion cannot be undone: offer closing first and say what it leaves running.
- Before deletion: the person asked for this app, you read it with `pachca_get_app` and named it, its id and whether it is the copy. They know that the base, files, secrets and the bot go, and that records are taken out beforehand by the app itself.
- With a terminal give `npx pachca-app delete` (the copy: `--mode staging`) for the person's own window: it clears the record in `.pachca-app.json` itself. Without one call `pachca_delete_app`, leave the program's confirmation on, and have that record removed by hand where the folder is. Otherwise this file is edited only when the text of a refusal says so.
