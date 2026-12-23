# Without a terminal on the person's computer

Decide by the tools you have in this session, not by the name of your program.

| Where you are | Talks to Pachca | Builds the folder | Uploads |
| --- | --- | --- | --- |
| A chat with `pachca_*` tools and no shell | By MCP | No | No |
| A chat with a code sandbox | By MCP only | Yes, if the npm registry answers: `npm view @pachca/app-sdk version` | No: the sign-in stays on the person's computer |
| A cloud session of a coding agent | By the token in its environment, if the network allows | Yes | Yes, with that token |
| A chat with neither | No | No | No: hand over the agreed task as text |

A terminal is often one step away: if the person has a program with an agent and a terminal on their computer, offer to continue there.

## Asked to build an app, with no shell

Say it in the first line: here you prepare the app, a program with a terminal builds and uploads it. Then do the part that decides the result: the first answer with its questions ([first-version.md](first-version.md)), the capabilities page, the ready app to start from, the look, the rights and hosts it will need.

To choose the ready app by pictures, send the person to the «каталог приложений», <https://pachca.com/custom-apps/catalog>. It installs nothing: each ready app there has its code and a prompt for an agent with a terminal, and the end of its address (`/catalog/crm`) is its name for `--from`. «Приложение с нуля» (`/catalog/from-scratch`) has only a prompt and means the template, without `--from`.

Hand over one block to paste into that program, opened in an empty folder:

```text
Собери приложение Пачки по этому описанию. Прочитай https://dev.pachca.com/guides/apps/agents.md
и https://dev.pachca.com/guides/apps/examples.md, а в созданной папке AGENTS.md.
Если скиллов pachca-apps и pachca-apps-design у тебя нет, прочитай их по адресам
https://dev.pachca.com/.well-known/skills/pachca-apps/SKILL.md
и https://dev.pachca.com/.well-known/skills/pachca-apps-design/SKILL.md и иди по их шагам.

Название и зачем: …
Кто пользуется, будут ли гости: …
Записи и их поля: …
Кто что видит и меняет: …
Экраны и что на каждом: …
Вид: дизайн-система Пачки / свой стиль (цвета, шрифт, логотип, картинка)
Сообщения бота: кому, о чём, когда
Внешние сервисы и каким нужен ключ: …
Готовое приложение за основу: …
Что приняли по умолчанию: …
Кому открыть после моей проверки: …
В конце дай ссылку на приложение, скажи, что проверить, и предложи открыть его этим людям.
```

Nobody on the team has such a program: the text is enough for a developer to start from, and any colleague may build and check the folder. The owner or an administrator uploads it and becomes the author.

Leave `pachca_create_app` out of this: it makes an app without code, open only to its author, that the folder built later does not know. Colleagues see «Нет доступа к приложению», its author «Приложение ещё не загружено».

## A chat with a code sandbox

The registry answered: create the folder (`--from` for a ready app), read its `AGENTS.md`, write the code, run `check` and `build`, they need no sign-in. `npx pachca-app preview` serves the screens in the sandbox too, and `--shots` works only where a browser is installed: without one say that the look is checked in the uploaded app. Give the folder as an archive without `node_modules`, `_generated`, `dist`, `.preview` and `*.local`, and the commands for the person's terminal in order: unpack, `npm install`, `npx pachca-app check`, once `npm install -g @pachca/cli` and `pachca auth login`, then `npx pachca-app ship`. Every next archive is unpacked over the same folder, and the files you removed are named for deletion: `.pachca-app.json`, written there by the first `ship`, has to stay, or the next one makes another app with an empty base. Tokens stay out of the sandbox.

## A cloud session

- The CLI takes a ready token from `PACHCA_TOKEN`: a personal token of the owner or an administrator with `apps:read` and `apps:write` only, put by the person into the environment settings of the session. A bot token does not carry these rights.
- The machine is temporary: commit `.pachca-app.json` right after the first `ship`, also when it stopped at consent, and after every upload. A session that starts without it makes a second app with an empty base.
- Exit code 4: bring the list and the link from the line «Согласие» to the person in your reply and end the turn. After **Разрешить эти права** in Pachca the same command goes through as it was, also from another session with the same folder; the consent lives 7 days. `--html consent.html` writes it as one page to send along, keep that file out of git. The printed command with `--approve-consent-screen` is for a yes in the conversation: it fits this app and this list of rights, so leave the folder as it is until the answer.
- No network to Pachca: build and check here, push the branch and give the person the commands for their computer: take the branch, `npm install`, once `npm install -g @pachca/cli` and `pachca auth login`, then `npx pachca-app ship`. After it, also when it stopped at consent, they commit and push `.pachca-app.json`: the next session goes on from it.
- Upload on every push is CI: «Загрузка из CI» at <https://dev.pachca.com/guides/apps/versions.md>.

## What MCP gives an existing app

- Look: `pachca_list_apps`, `pachca_get_app`, `pachca_get_app_access` (who opens it), `pachca_list_app_audiences`, `pachca_list_app_connectors`, `pachca_list_app_logs`, `pachca_list_app_secrets` (names only). Change by the person's answer: `pachca_update_app` (name, icon, `listed`), `pachca_update_app_access`, `pachca_update_app_audience`. On a direct request: `pachca_delete_app`.
- This is enough for a review of the workspace's apps, for «не открывается», for access and for the cause of a failed job: [existing-app.md](existing-app.md). The repair of code goes to the program with the folder. The values of secrets and the OAuth clients of connectors the owner or an administrator enters in Pachca on a computer: give the link to the tab, `https://app.pachca.com/integrations/apps/<id>?tab=secrets` for **Секреты** or `?tab=connectors` for **OAuth-коннекторы** (the id comes from `pachca_list_apps`, the copy has its own). **Скачать код** on the tab **Основное** gives the sources only to read: the archive has no `.pachca-app.json`, and `ship` from it makes another app with an empty base. Work goes on in the folder that uploaded the app or in one from `pull`.
- From outside an app is called in two ways. A function with `callers: { api: true }` runs with an employee's token: MCP `pachca_search_app_functions`, `pachca_read_app_function`, `pachca_call_app_function`, the same in the API and the CLI. A `webhook` takes a POST at `https://pachca-app-<id>.apps.pachca-usercontent.ru/_hooks/<name>`, where `<id>` comes from the app's link `https://app.pachca.com/app/<id>` and `<name>` is the export name of its `webhook` function. The request passes the check declared in that function: a signature, the sender's address or both. The answer is `200` with `{"ok":true}` at once, or the `reply` declared in the function, and carries no result: the handler writes it into a table or sends it as a message of the app's bot. An answer in the same chat comes from a message to the app's bot: if the bot has a command, write it in a chat with the bot.
