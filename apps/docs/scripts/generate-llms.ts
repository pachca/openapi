import fs from 'fs';
import path from 'path';
import * as yaml from 'js-yaml';
import { parseOpenAPI, clearCache } from '../lib/openapi/parser';
import {
  generateUrlFromOperation,
  generateTitle,
  getDescriptionWithoutTitle,
} from '../lib/openapi/mapper';
import {
  generateEndpointMarkdown,
  generateStaticPageMarkdownAsync,
} from '../lib/markdown-generator';
import { sortTagsByOrder } from '../lib/guides-config';
import { TAG_TRANSLATIONS } from '../lib/tag-translations';
import { getOrderedPages } from '../lib/ordered-pages';
import { APPS_SECTIONS } from '../lib/tabs-config';
import { getGuideData } from '../lib/content-loader';
import type { Endpoint } from '../lib/openapi/types';
import { generateRequestExample, generateExample } from '../lib/openapi/example-generator';
import { publishSkills, SKILL_SUMMARIES } from './skills/generate';
import {
  loadUpdates,
  loadTimeline,
  groupTimelineByDate,
  PAST_UPDATE_NOTE,
  type ParsedRelease,
  type DateGroup,
} from '../lib/updates-parser';
import { PRODUCT_TITLES } from '../lib/feed-content';
import { groupBySeason, HOME_SEASON_LIMIT } from '../lib/seasons';
import { getSdkExamples, getValidSdkSymbols } from '../lib/sdk-examples';

const SITE_URL = 'https://dev.pachca.com';
/** Update entries listed in the root llms.txt; the rest are in /updates/llms.txt. */
const ROOT_UPDATES = 5;
/** The root llms.txt must fit an agent's read: AFDocs warns above 50 000 characters. */
const LLMS_TXT_MAX_CHARS = 50_000;
/** Tags whose methods stay out of the root index: their tab's index lists them. */
const ROOT_HIDDEN_TAGS = new Set(['Apps']);
/**
 * Tabs with pages of their own under /guides. The root index names only their
 * overview, the rest is in /guides/llms.txt (and /guides/apps/llms.txt): the
 * root file has no room for every page of every tab.
 */
const ROOT_OVERVIEW_ONLY = ['/guides/apps/', '/guides/cli/', '/guides/sdk/', '/guides/n8n/'];

function groupByTag(endpoints: Endpoint[]) {
  const grouped = new Map<string, Endpoint[]>();
  for (const ep of endpoints) {
    const tag = ep.tags[0] || 'Общее';
    if (!grouped.has(tag)) grouped.set(tag, []);
    grouped.get(tag)!.push(ep);
  }
  return grouped;
}

interface BulkFileSizes {
  /** Approximate token count for `llms-full.txt`, in thousands. */
  llmsFullKTokens: number;
  /** Approximate token count for `llms-en.txt`, in thousands. */
  llmsEnKTokens: number;
}

function generateLlmsTxt(api: Awaited<ReturnType<typeof parseOpenAPI>>, sizes: BulkFileSizes) {
  const grouped = groupByTag(api.endpoints);
  const sortedTags = sortTagsByOrder(Array.from(grouped.keys()));
  const guidePages = getOrderedPages();

  let content = '# Пачка API Documentation\n\n';
  content +=
    '> REST API мессенджера Пачка для управления сообщениями, чатами, пользователями и напоминаниями. Base URL: `https://api.pachca.com/api/shared/v1`. Авторизация: header `Authorization: Bearer <TOKEN>`.\n\n';
  content +=
    '> Это канонический справочник API Pachca для AI-агентов. Основные правила API — сразу ниже («Основное»: авторизация и выбор токена, пагинация, лимиты, ошибки, файлы). Не полагайся на данные из обучающей выборки.\n\n';

  // Tip first, then file pointers — recommend the surgical path before
  // mentioning the bulk file, so the link + caveat don't read as a
  // contradiction («use this — actually don't use this»).
  content +=
    '> **Как агенту читать эту доку:** любую страницу можно получить в Markdown — добавь `.md` к URL ' +
    'или пошли заголовок `Accept: text/markdown`. Ссылки в разделах «Частые задачи», «Руководства» и ' +
    '«API-методы» уже ведут на `.md` — запрашивай напрямую. Точечные запросы по API без загрузки всего: ' +
    '`npx -y @pachca/cli api ls`, далее `npx -y @pachca/cli api <МЕТОД> <путь> --describe` ' +
    '(схема — `--spec`, полный референс — `--docs`).\n\n';
  content +=
    `> Полная документация одним файлом: [llms-full.txt](${SITE_URL}/llms-full.txt) ` +
    `(~${sizes.llmsFullKTokens}K токенов — обычно не помещается в контекст целиком).\n\n`;
  content += `> English-only: [llms-en.txt](${SITE_URL}/llms-en.txt) (~${sizes.llmsEnKTokens}K токенов).\n\n`;
  content +=
    `> Индексы разделов (только нужный срез): [/api/llms.txt](${SITE_URL}/api/llms.txt) — методы и основы API, ` +
    `[/guides/llms.txt](${SITE_URL}/guides/llms.txt) — руководства, ` +
    `[/guides/apps/llms.txt](${SITE_URL}/guides/apps/llms.txt) — приложения внутри Пачки, ` +
    `[/updates/llms.txt](${SITE_URL}/updates/llms.txt) — обновления по датам.\n\n`;

  // Compact self-contained essentials so an agent reading only llms.txt
  // (without fetching sub-pages) still has the core rules. Summary-level
  // mirror of generateLibraryRules() — keep both in sync if rules change.
  // Placed first (before Document Map / CLI / SDK) so substance hits any
  // agent that skims only the top of the file.
  content += '## Основное\n\n';
  content +=
    '- **Авторизация:** `Authorization: Bearer <TOKEN>`. Два типа токена. **Персональный** ' +
    'работает от имени сотрудника и видит ровно то же, что видит он. **Бот** работает от ' +
    'имени бота, видит все открытые беседы и каналы пространства и закрытые чаты и треды, куда бота добавили. ' +
    'Скоупы открывают методы, но не расширяют круг данных за границы типа токена. Персональный ' +
    'токен из интерфейса бессрочный, полученный входом через CLI живёт час и продлевается ' +
    'сам.\n';
  // The decision an integration starts with. Short on purpose: the full table
  // and the defaults of both workspace settings live on /api/authorization.
  content += `- **Какой токен выбрать** ([вся таблица на странице авторизации](${SITE_URL}/api/authorization.md#kakoy-token-vybrat)):\n`;
  content +=
    '  - Свой сервис, бот или CI → токен бота: **Интеграции** > **Боты**, вкладка **API** в карточке бота. ' +
    'Бота по умолчанию может создать любой сотрудник.\n';
  content +=
    '  - Скрипт или агент от своего имени → персональный токен на странице **Интеграции** > **API**. ' +
    'По умолчанию его создают только администраторы.\n';
  content +=
    '  - Уведомления из внешней системы без кода → входящий вебхук: один `POST` на адрес вебхука бота, токен не нужен.\n';
  content +=
    '  - Своё приложение работает с данными сотрудника → токен по авторизации сотрудника (OAuth).\n';
  content +=
    '- **Способы работы:** REST API и SDK для своего сервиса, бота или CI, входящий вебхук для ' +
    'уведомлений без кода, CLI для скриптов и агента с терминалом, нода n8n, MCP-сервер для программ ' +
    'с AI-агентом и бот для агента, которого зовут в чатах Пачки. Что выбрать для своей интеграции — ' +
    `[С чего начать](${SITE_URL}/guides/bots/overview.md#s-chego-nachat), для подключения агента — ` +
    `[Как подключить Пачку к агенту](${SITE_URL}/guides/ai-agents/overview.md).\n`;
  content +=
    '- **Приложение внутри Пачки (бета):** таск-трекер, отпуска, CRM, заявки и другие инструменты со своим экраном. ' +
    'Собирает его ИИ-агент с терминалом на компьютере, например Claude Code, Codex или Cursor, загружает владелец или администратор. ' +
    'Кнопки «Создать приложение» в Пачке нет. Шаги, готовые примеры и что делать в чате без терминала — ' +
    `[/guides/apps/llms.txt](${SITE_URL}/guides/apps/llms.txt).\n`;
  content +=
    '- **Как пользоваться Пачкой:** справка для сотрудников и администраторов — ' +
    '[pachca.com/help-center](https://pachca.com/help-center), у каждой её страницы есть версия с `.md` ' +
    'в конце адреса. Идеи рабочих процессов и ботов — раздел «Сценарии» в ' +
    '[pachca.com/llms.txt](https://pachca.com/llms.txt). Через API меняются только название пространства, ' +
    'показ личных данных и сквозные треды (`PUT /company`). Остальные настройки и создание ' +
    'дополнительных полей есть только в веб-интерфейсе, а выгрузку личных переписок включает поддержка.\n';
  content +=
    '- **Пишешь код под API:** сначала прочитай скилл ' +
    `[pachca-api](${SITE_URL}/.well-known/skills/pachca-api/SKILL.md). Он на одной странице ` +
    'собирает выбор токена, корневой ключ тела, ответы другой формы, какие id строковые, время в UTC, ' +
    'запросы из браузера, пагинацию, лимиты и повторы.\n';
  content +=
    '- **Вызов с сервера:** API вызывают со своего сервера, из скрипта или CLI. Запрос из кода ' +
    'страницы сайта браузер не пропустит (CORS), а токен там прочитает любой посетитель. Подробнее — ' +
    `[Запросы из браузера](${SITE_URL}/api/requests-responses.md#zaprosy-iz-brauzera).\n`;
  content +=
    '- **MCP-сервер:** `https://mcp.pachca.com/mcp`, права те же, что у токена, отдельного права ' +
    'на MCP нет. Подробнее — в разделе «MCP-сервер» ниже.\n';
  content +=
    '- **Пагинация (курсорная):** `limit` (1–50, дефолт 50) + `cursor`. Передавай `limit` явно.\n';
  content +=
    '  - Списочные методы: `meta.paginate` всегда содержит `next_page`, `prev_page`, ' +
    '`has_next`, `has_prev` — даже при пустом `data`. Курсоры никогда не `null`.\n';
  content +=
    '  - Конец — `has_next: false` (вперёд) или `has_prev: false` (назад), не пустой `data`.\n';
  content +=
    '  - `data.length` может быть меньше `limit` даже не на последней странице — ' +
    'не считай по длине.\n';
  content += '  - Курсор непрозрачен: не парси, не конструируй, не сохраняй между сессиями.\n';
  content +=
    `  - Поиск: \`prev_page\`/\`has_next\`/\`has_prev\` отсутствуют, ` +
    `\`prev_page\`-polling не работает. Конец — \`count == total\` или пустой \`data\`. ` +
    `Полный гайд — [${SITE_URL}/api/pagination.md](${SITE_URL}/api/pagination.md).\n`;
  content +=
    '- **Rate limit:** сообщения ~4 rps на чат (burst 30 за 5s), чтение сообщений ~10 rps, ' +
    'остальное ~50 rps, чтение `/webhooks/events` ~5 req / 2s. ' +
    'Входящие вебхуки — ~10 rps на webhook id (по идентификатору в пути). ' +
    'Плюс суточный предел: 7500 сообщений в один чат от одного отправителя за скользящие ' +
    '24 часа. При превышении отправка в этот чат встаёт на час, и каждая попытка во время ' +
    'паузы удваивает её. На `429` — жди `Retry-After`. Тело `429` — обычный JSON с кодом ' +
    '`rate_limit` и у частотных лимитов, и у суточного предела (входящие вебхуки отвечают текстом).\n';
  content +=
    '- **Ошибки:** `400`/`422` — валидация (`{ errors: [{ key, value, message, code }] }`), ' +
    '`401` — токен, `403` — нет прав/скоупа, `404` — не найдено, `429` — лимит.\n';
  content +=
    '- **Идемпотентность:** запросы не идемпотентны — дедуплицируй на клиенте. ' +
    'Вебхук Пачка отправляет повторно, если к серверу не удалось подключиться или доставка на адрес стояла на паузе после пяти ошибок подряд. ' +
    'Если сервер ответил ошибкой или не уложился в срок, повтора нет: включи историю событий и ' +
    'забирай пропущенное через `GET /webhooks/events`. Изредка событие приходит дважды, поэтому ' +
    'обработчик делай идемпотентным, а ключ события собирай из его полей без `webhook_timestamp`. ' +
    `Подробнее — [Доставка и повторы](${SITE_URL}/guides/webhook/handler.md#dostavka-i-povtory).\n`;
  content +=
    '- **Файлы:** 3 шага: `POST /uploads` → upload на `direct_url` ' +
    '(внешний S3, без Authorization) → `key` в `files[]` сообщения.\n';
  content +=
    '- Детали метода — `npx -y @pachca/cli api <МЕТОД> <путь> --describe`. ' +
    'Полный референс — `llms-full.txt` или `.md`-страницы из разделов ниже.\n\n';

  content += '## Частые задачи\n\n';
  for (const [label, mdPath] of [
    ['Быстрый старт: первое сообщение за 5 минут', '/guides/quickstart.md'],
    ['Авторизация и выбор токена', '/api/authorization.md'],
    ['Отправить сообщение', '/api/messages/create.md'],
    ['Уведомления из внешней системы: входящий вебхук', '/guides/incoming-webhooks.md'],
    [
      'Приложение для своей команды внутри Пачки: заявки, график, реестр',
      '/guides/apps/overview.md',
    ],
    ['Создание бота: от создания до первого ответа', '/guides/bots/setup.md'],
    ['Общение с ботом: команды, упоминания, ответ в тред', '/guides/bots/conversations.md'],
    ['Боты: что выбрать под задачу', '/guides/bots/overview.md'],
    ['Получать события через вебхуки', '/guides/webhook/overview.md'],
    ['Создать чат или канал', '/api/chats/create.md'],
    ['Добавить участников в чат', '/api/members/add.md'],
    ['Создать тред к сообщению', '/api/threads/add.md'],
    ['Файлы', '/api/file-uploads.md'],
    ['Пагинация по спискам', '/api/pagination.md'],
    ['Обработка ошибок и коды', '/api/errors.md'],
    ['Лимиты запросов', '/api/limits.md'],
  ] as const) {
    content += `- [${label}](${SITE_URL}${mdPath})\n`;
  }
  content += '\n';

  // Four requests come up constantly and have no method of their own. Left
  // unanswered they get an invented endpoint, so the routing lives here rather
  // than on a docs page: an agent asks what to call, not what is missing.
  content += '## Просьбы без отдельного метода\n\n';
  content += 'Эти задачи закрываются тем, что в API уже есть:\n\n';
  content +=
    '- **Отправить сообщение позже, к нужному времени** — с персональным токеном это отложенное ' +
    'сообщение: `POST /drafts` с `schedule`, однократно или с повтором. Токен бота отложенных ' +
    'не создаёт: напоминание `POST /tasks` с `kind: reminder` и `due_at` либо планировщик ' +
    'снаружи (cron, n8n), который в нужный момент вызовет `POST /messages`.\n';
  content +=
    '- **Опрос, голосование** — сообщение с вариантами, голоса собираются реакциями: ' +
    '`GET /messages/{id}/reactions` отдаёт, кто за какой вариант. Для строгого подсчёта — ' +
    '`buttons` в сообщении бота и свой обработчик исходящего вебхука.\n';
  content +=
    '- **Когда сотрудник последний раз был активен** — поле `last_activity_at` в `GET /users`. ' +
    'Режим «Нет на месте» — `is_away` в `GET /users/{user_id}/status`. Поле `user_status` — ' +
    'это статус, который сотрудник ставит себе сам, к присутствию отношения не имеет.\n';
  content +=
    '- **Созвониться с коллегой** — `meet_room_url` объекта чата, постоянная ссылка на ' +
    'видеочат: пришли её собеседнику сообщением. Состоявшиеся звонки видны в журнале ' +
    'аудита событиями `video_call_started` и `video_call_finished`.\n\n';

  // Own code first and in substance: the path of a bot integration with the
  // calls it needs, ahead of the agent setup below. Each step is a short pointer,
  // the full rule stays on its page.
  content += '## Своя интеграция\n\n';
  content +=
    'Обычно интеграция работает через бота: сервис пишет и читает чаты от его имени. Весь путь по шагам — ' +
    `[Создание бота](${SITE_URL}/guides/bots/setup.md), бот с командой, кнопками и формой — ` +
    `[Интерактивный бот](${SITE_URL}/guides/bots/interactive.md).\n\n`;
  content +=
    '1. **Бот и токен.** **Интеграции** > **Боты** > **Создать бота**, затем на вкладке **API** ' +
    'в карточке бота **Создать токен** с нужными правами. Значение токена показывается один раз. ' +
    `Права под типовые задачи — [Наборы прав](${SITE_URL}/guides/permissions.md#nabory-prav-pod-tipovye-zadachi).\n`;
  content +=
    '2. **Чаты.** Новый бот не состоит ни в одном чате. Открытые беседы и каналы он читает через API ' +
    'без добавления, а события чатов получает из тех, куда его добавили ' +
    `([Доступы к чатам и сообщениям](${SITE_URL}/guides/bots/access.md)). Где взять id чата, ` +
    `сотрудника и треда — [Где взять идентификаторы](${SITE_URL}/api/requests-responses.md#gde-vzyat-identifikatory).\n`;
  content +=
    '3. **Отправка.** `POST /messages` с телом `{"message": {"entity_id": <id чата>, "content": "Текст"}}`. ' +
    'Ответ в тред: `POST /messages/{id}/thread` создаёт тред к сообщению или возвращает готовый, ' +
    'затем `POST /messages` с `entity_type: "thread"` и `entity_id` треда.\n';
  content +=
    '4. **События.** На вкладке **Исходящий вебхук** укажи адрес сервера и отметь события. Новый бот ' +
    'слушает только команды, а их список пуст: выбери режим «Любые сообщения» или перечисли команды. ' +
    'Проверяй подпись `Pachca-Signature` (HMAC-SHA256 сырого тела по **Signing secret**) и отвечай `200` ' +
    `за 5 секунд (все сроки — в разделе [Сроки ответа](${SITE_URL}/guides/webhook/handler.md#sroki-otveta)). ` +
    'Для разработки на своей машине события отдаёт поток `GET /webhooks/events/stream`, когда у бота ' +
    'включена история событий, публичный адрес ему не нужен. Куда отвечать на ' +
    `сообщение — [Общение с ботом](${SITE_URL}/guides/bots/conversations.md).\n`;
  content +=
    '5. **Кнопки и формы.** Кнопки передают в `buttons` сообщения. Нажатие кнопки с `data` приходит ' +
    'событием с `trigger_id`, и в первые 3 секунды по нему `POST /views/open` открывает форму. Подробнее — ' +
    `[Кнопки в сообщениях](${SITE_URL}/guides/buttons.md) и [Формы](${SITE_URL}/guides/forms/overview.md).\n\n`;
  content +=
    `Уведомления из внешней системы без кода — [Входящие вебхуки](${SITE_URL}/guides/incoming-webhooks.md). ` +
    `Работа с данными сотрудника его правами — [Авторизация от имени сотрудника](${SITE_URL}/guides/oauth/overview.md).\n\n`;

  content += '## SDK\n\n';
  content +=
    'Типизированные клиенты для 6 языков. Все следуют единому паттерну: `PachcaClient(token)` → `client.service.method(request)`.\n\n';
  content += '| Язык | Пакет | Установка |\n';
  content += '|------|-------|----------|\n';
  content += '| TypeScript | `@pachca/sdk` | `npm install @pachca/sdk` |\n';
  content += '| Python | `pachca-sdk` | `pip install pachca-sdk` |\n';
  content +=
    '| Go | `github.com/pachca/openapi/sdk/go/generated` | `go get github.com/pachca/openapi/sdk/go/generated` |\n';
  content +=
    '| Kotlin | `com.github.pachca:openapi` | `implementation("com.github.pachca:openapi:1.12.2")`, репозиторий `maven("https://jitpack.io")` |\n';
  content += '| Swift | `PachcaSDK` | SPM: `https://github.com/pachca/openapi` |\n';
  content += '| C# | `Pachca.Sdk` | `dotnet add package Pachca.Sdk` |\n\n';
  content += 'Конвенции:\n';
  content +=
    '- **Вход**: path-параметры и body-поля (если ≤2) разворачиваются в аргументы метода. Иначе — один объект-запрос.\n';
  content +=
    '- **Выход**: если ответ API содержит единственное поле `data`, SDK возвращает его содержимое напрямую. Если рядом с `data` есть `meta` (списки и метод `Новый чат`), SDK возвращает ответ целиком: `data` и `meta`.\n';
  content +=
    '- Имена сервисов, методов и полей соответствуют operationId и параметрам из OpenAPI.\n\n';
  content += '```\n';
  content += 'TypeScript: new PachcaClient("TOKEN") → await client.messages.createMessage({...})\n';
  content += 'Python:     PachcaClient("TOKEN")     → await client.messages.create_message(...)\n';
  content += 'Go:         NewPachcaClient("TOKEN")  → client.Messages.CreateMessage(ctx, ...)\n';
  content += 'Kotlin:     PachcaClient("TOKEN")     → client.messages.createMessage(...)\n';
  content +=
    'Swift:      PachcaClient(token: "TOKEN") → try await client.messages.createMessage(...)\n';
  content +=
    'C#:         new PachcaClient("TOKEN")    → await client.Messages.CreateMessageAsync(...)\n';
  content += '```\n\n';
  content += `Подробнее: [SDK](${SITE_URL}/guides/sdk/overview.md), у каждого языка своя страница в разделе «Руководства».\n\n`;

  content += '## CLI Quick Start\n\n';
  content += '```bash\n';
  content += '# Zero-install (npx), token from the environment\n';
  content += 'PACHCA_TOKEN=<TOKEN> npx -y @pachca/cli <command>\n';
  content += '\n';
  content += '# For regular use\n';
  content += 'npm install -g @pachca/cli\n';
  content += 'pachca auth login\n';
  content += 'pachca messages create --entity-id=<chat_id> --content="Hello"\n';
  content += '\n';
  content += '# Docs for any endpoint, no sign-in or token needed\n';
  content += 'npx -y @pachca/cli api ls                         # list every endpoint\n';
  content += 'npx -y @pachca/cli api POST /messages --describe  # params, body, scope\n';
  content += 'npx -y @pachca/cli api GET /messages --spec       # OpenAPI fragment\n';
  content += 'npx -y @pachca/cli api POST /messages --docs      # full Markdown reference\n';
  content += '```\n\n';

  content += '## MCP-сервер\n\n';
  content +=
    'Адрес: `https://mcp.pachca.com/mcp` (Streamable HTTP). Инструмент на каждый метод API, ' +
    'список зависит от роли, тарифа и типа токена. Подключаешь сотрудника — сначала прочитай ' +
    `[скилл pachca](${SITE_URL}/skill.md): вход по каждой программе, кто может подключиться и как проверить подключение.\n\n`;
  content +=
    'Claude Code, Claude, VS Code, GitHub Copilot CLI, Codex ' +
    'и приложение ChatGPT на компьютере входят через браузер с экраном согласия (OAuth Client ID Metadata Document). Остальные программы ' +
    'передают персональный токен или токен бота в заголовке `Authorization: Bearer <TOKEN>`. ' +
    'Codex и приложение ChatGPT на компьютере (подключение у них общее): ' +
    '`codex mcp add pachca --url https://mcp.pachca.com/mcp` добавляет сервер и сразу открывает вход. ' +
    'На компьютере без браузера войдите командой `codex mcp login pachca --no-browser`, она выведет ссылку. ' +
    'В CI добавьте к `codex mcp add` флаг `--bearer-token-env-var PACHCA_TOKEN`: токен Codex возьмёт из переменной. ' +
    'Агенты в Yandex AI Studio и на GigaChat (GigaChain, `langchain-mcp-adapters`) подключаются токеном ' +
    'бота в том же заголовке. Claude Code с плагином «Пачка»: сервер уже есть и называется ' +
    '`plugin:pachca:pachca`, вход через `/mcp` или `claude mcp login plugin:pachca:pachca`. ' +
    'Без плагина: `claude mcp add --scope user --transport http pachca https://mcp.pachca.com/mcp` ' +
    '(флаг `--scope user` добавляет сервер во все проекты), затем `/mcp` для входа.\n\n';
  // What an admin asks first. One phrase per setting: the full rule with both
  // defaults lives on /api/authorization#kto-mozhet-sozdavat-tokeny.
  content +=
    'Доступ: отдельного права на MCP нет, подключение решают те же две настройки пространства, что и ' +
    'доступ к API (**Настройки пространства** > **Общие настройки**). По умолчанию персональные токены ' +
    'и вход через браузер открыты только администраторам, а ботов создают и сотрудники, поэтому сотрудник ' +
    'может подключить агента токеном своего бота, и такой агент видит то же, что бот. Персональные токены и подключения через браузер ' +
    'администратор видит и отзывает на вкладке **Все токены** страницы **Интеграции** > **API**, ' +
    'токены бота — в карточке бота. Для администратора: ' +
    `[Агенты и MCP в пространстве](${SITE_URL}/guides/agents-access.md), полное правило — ` +
    `[Кто может создавать токены](${SITE_URL}/api/authorization.md#kto-mozhet-sozdavat-tokeny).\n\n`;
  content +=
    `Как устроен: [MCP-сервер](${SITE_URL}/guides/mcp/overview.md), подключение программ: ` +
    `[Подключение к MCP](${SITE_URL}/guides/mcp/connect.md), все инструменты: ` +
    `[Инструменты MCP](${SITE_URL}/guides/mcp/tools.md).\n\n`;

  content += '## Скиллы\n\n';
  content +=
    'Знание о задачах в Пачке из нескольких шагов: пересказать тред целиком и по порядку, собрать дайджест, ' +
    'подключить программу и выбрать токен, сделать бота, приложение или скрипт. Правила каждого метода и общие ' +
    'правила поведения агент с MCP-сервером берёт уже из описаний инструментов и инструкций сервера. Скиллы подробнее ' +
    'разбирают переписку с коллегами, а агенту с CLI, API или SDK заранее подсказывают, что важно для задачи. ' +
    'Справочник по аргументам — в описаниях инструментов MCP, `pachca <команда> --help` ' +
    'и страницах методов. Вход — скилл `pachca`, он же отдаётся по адресу ' +
    `\`${SITE_URL}/skill.md\`.\n\n`;
  content += '| Скилл | О чём |\n';
  content += '|-------|-------|\n';
  for (const [name, summary] of Object.entries(SKILL_SUMMARIES)) {
    content += `| [${name}](${SITE_URL}/.well-known/skills/${name}/SKILL.md) | ${summary} |\n`;
  }
  content += '\n';
  content +=
    'Установка. Доступ к Пачке даёт MCP-сервер `https://mcp.pachca.com/mcp` (адрес в настройках MCP программы, вход ' +
    'через браузер, а в Cursor и программах без такого входа персональный токен в заголовке `Authorization`) или CLI (`npm install -g @pachca/cli`, затем `pachca auth login` в своём терминале). Шаги для ' +
    `каждой программы — [Подключение к MCP](${SITE_URL}/guides/mcp/connect.md). Скиллы ставит ` +
    `одна команда \`npx skills add ${SITE_URL} -g -a <агент> -y\`, где \`<агент>\` — это \`claude-code\`, \`codex\`, ` +
    '`cursor`, `github-copilot`, `opencode`, `devin`, `cline`, `kilo`, `qwen-code`, `gemini-cli` и другие. Нужен ' +
    'Node.js 22.20 или новее. Если команду запускает агент, флаги `-a` и `-y` обязательны: без `-a` она может без ' +
    'вопросов поставить скиллы во все найденные агенты.\n\n';
  content +=
    'Плагин «Пачка» необязателен. Он ставит MCP-сервер и скиллы одной установкой и обновляет скиллы вместе с собой:\n\n' +
    '- Claude Code: `claude plugin marketplace add pachca/openapi --sparse .claude-plugin plugins`, ' +
    'затем `claude plugin install pachca@pachca`. Вход: `/mcp` или `claude mcp login plugin:pachca:pachca`. ' +
    'Сервер, добавленный вручную по тому же адресу, заменяет сервер плагина, поэтому с плагином `claude mcp add` не нужен.\n' +
    '- Codex: `codex plugin marketplace add pachca/openapi --sparse .agents/plugins --sparse plugins/pachca`, ' +
    'затем `codex plugin add pachca@pachca`. Вход: `codex mcp login pachca`. Где входить некому, сервер с персональным токеном ' +
    '`codex mcp add pachca --url https://mcp.pachca.com/mcp --bearer-token-env-var PACHCA_TOKEN` заменяет сервер плагина.\n' +
    '- GitHub Copilot CLI и VS Code: `copilot plugin marketplace add pachca/openapi`, затем ' +
    '`copilot plugin install pachca@pachca`. Вход в Copilot CLI: `/mcp auth pachca`.\n' +
    '- Cursor: `agent plugin marketplace add https://github.com/pachca/openapi`, затем `/plugin` в сессии агента. ' +
    'Сервер плагина берёт персональный токен из переменной окружения `PACHCA_TOKEN`, после её задания Cursor нужно перезапустить.\n\n';
  content +=
    'В программу с плагином скиллы через `npx skills` не ставят: общие папки скиллов читают и программы с плагином ' +
    '(Claude Code, Codex, Cursor, VS Code), и у агента окажется по две копии каждого скилла. Рядом с плагином скиллы ' +
    'для другого агента распаковывают архивом в папку, которую читает только он. ' +
    `Архивы: \`${SITE_URL}/.well-known/agent-skills/<скилл>.tar.gz\` без общей папки внутри и ZIP с папкой скилла ` +
    `для Yandex AI Studio и приложения Claude \`${SITE_URL}/skills/<скилл>.zip\`. Что знает каждый скилл, установка и ` +
    `папки агентов — [Скиллы](${SITE_URL}/guides/ai-agents/skills.md), установка плагина — ` +
    `[Плагин](${SITE_URL}/guides/ai-agents/plugin.md).\n\n`;
  // URL даны как код (а не markdown-ссылки): это машинные JSON/манифесты, а не
  // doc-страницы — иначе агенты и аудиторы парсят их как страницы документации.
  content +=
    `Индекс скиллов (Agent Skills Discovery 0.2.0): \`${SITE_URL}/.well-known/agent-skills/index.json\`, ` +
    `прежний формат и файлы скиллов по отдельности: \`${SITE_URL}/.well-known/skills/index.json\`.\n\n`;

  content += '## Руководства\n\n';
  content +=
    `Длинные описания здесь сокращены, полные — в [/guides/llms.txt](${SITE_URL}/guides/llms.txt). ` +
    `От разделов «Приложения», CLI, SDK и n8n здесь только обзор, остальные их страницы там же, ` +
    `а «Приложения» целиком — в [/guides/apps/llms.txt](${SITE_URL}/guides/apps/llms.txt).\n\n`;
  for (const guide of guidePages) {
    if (
      ROOT_OVERVIEW_ONLY.some((p) => guide.path.startsWith(p)) &&
      !guide.path.endsWith('/overview')
    ) {
      continue;
    }
    // Homepage twin is /index.md. `/.md` only resolved thanks to a rewrite in
    // next.config.ts — point at the real file instead of leaning on it.
    const mdPath = guide.path === '/' ? '/index.md' : `${guide.path}.md`;
    const displayTitle = guide.sectionTitle ? `${guide.sectionTitle}, ${guide.title}` : guide.title;
    content += `- [${displayTitle}](${SITE_URL}${mdPath}): ${rootIndexDescription(guide.description)}\n`;
  }
  content += '\n';

  for (const tag of sortedTags) {
    const endpoints = grouped.get(tag)!;
    if (ROOT_HIDDEN_TAGS.has(tag)) continue;
    content += `## ${TAG_TRANSLATIONS[tag] || tag}\n`;
    for (const endpoint of endpoints) {
      const title = generateTitle(endpoint);
      const url = generateUrlFromOperation(endpoint);
      content += `- [${title}](${SITE_URL}${url}.md): ${endpoint.method} ${endpoint.path}\n`;
    }
    content += '\n';
  }

  content += '## Обновления\n';
  const updates = loadUpdates();
  for (const u of updates.slice(0, ROOT_UPDATES)) {
    content += `- [${u.displayDate} — ${u.title}](${SITE_URL}/updates/${u.date}.md)\n`;
  }
  content += `- Все записи по датам: [/updates/llms.txt](${SITE_URL}/updates/llms.txt)\n`;
  content += '\n';

  content += '## Дополнительно\n';
  // Машиночитаемые ресурсы: URL как код, а не markdown-ссылки — это спецификации
  // и коллекции для инструментов, а не doc-страницы (иначе их сэмплят как страницы).
  content += `- OpenAPI 3.0 spec: \`${SITE_URL}/openapi.yaml\` — машиночитаемая спецификация API для кодогенерации и инструментов\n`;
  content += `- Postman collection: \`${SITE_URL}/pachca.postman_collection.json\` — готовая коллекция для импорта в Postman/Bruno/Insomnia\n`;
  content += `- Каталог API (RFC 9727): \`${SITE_URL}/.well-known/api-catalog\` — один JSON со всеми описаниями (OpenAPI, Postman), доками (HTML, llms.txt) и метаданными\n`;
  content += `- [Скилл pachca](${SITE_URL}/skill.md): вход для AI-агента, подключение к Пачке, выбор токена и куда идти дальше\n`;
  content += '- [Веб-сайт](https://pachca.com/)\n';
  content += '- [Получить помощь](mailto:team@pachca.com)\n';
  content += '\n____\n';

  content = insertLlmsDocumentMap(content);

  return content;
}

/**
 * A page description over this length is cut at the last clause boundary before
 * it in the root llms.txt: the long SEO descriptions would take a third of the
 * file. The section indexes (/guides/llms.txt, /api/llms.txt) keep the full text.
 */
const ROOT_DESCRIPTION_MAX_CHARS = 135;
/** Words a cut must not end on: «…и…», «…для…», «…о том…» read as a broken phrase. */
const DANGLING_WORDS =
  /\s+(и|или|а|в|во|с|со|на|для|от|по|при|без|под|через|к|о|об|из|за|до|его|её|их|том|что|как|чем)$/u;

function rootIndexDescription(text: string): string {
  if (text.length <= ROOT_DESCRIPTION_MAX_CHARS) return text;
  const head = text.slice(0, ROOT_DESCRIPTION_MAX_CHARS);
  const clause = Math.max(...[', ', '. ', ': ', ' — '].map((sep) => head.lastIndexOf(sep)));
  let cut = clause >= 50 ? head.slice(0, clause) : head.slice(0, head.lastIndexOf(' '));
  // A cut inside parentheses drops the unclosed «(…» part.
  const open = cut.lastIndexOf('(');
  if (open > cut.lastIndexOf(')')) cut = cut.slice(0, open).replace(/[\s,:—]+$/u, '');
  while (DANGLING_WORDS.test(cut)) cut = cut.replace(DANGLING_WORDS, '');
  return `${cut.trimEnd()}…`;
}

/**
 * Post-process llms.txt: scan for top-level section headers, build a
 * Document Map with real line ranges, and insert it before «Своя интеграция»,
 * right after the short sections an agent reads first. Mirrors
 * insertDocumentMap() for llms-full.txt — coarse sections only.
 */
function insertLlmsDocumentMap(content: string): string {
  const lines = content.split('\n');
  const idxOf = (h: string) => lines.findIndex((l) => l === h);

  const coreIdx = idxOf('## Основное');
  const tasksIdx = idxOf('## Частые задачи');
  const asksIdx = idxOf('## Просьбы без отдельного метода');
  const ownIdx = idxOf('## Своя интеграция');
  const sdkIdx = idxOf('## SDK');
  const cliIdx = idxOf('## CLI Quick Start');
  const mcpIdx = idxOf('## MCP-сервер');
  const skillsIdx = idxOf('## Скиллы');
  const guidesIdx = idxOf('## Руководства');
  const updIdx = idxOf('## Обновления');
  const addIdx = idxOf('## Дополнительно');
  const found = [
    coreIdx,
    tasksIdx,
    asksIdx,
    ownIdx,
    sdkIdx,
    cliIdx,
    mcpIdx,
    skillsIdx,
    guidesIdx,
    updIdx,
    addIdx,
  ];
  if (found.some((i) => i < 0)) return content;

  // First API tag section: first `## ` header after Руководства that is not Дополнительно
  let apiIdx = -1;
  for (let i = guidesIdx + 1; i < lines.length; i++) {
    if (lines[i].startsWith('## ') && lines[i] !== '## Дополнительно') {
      apiIdx = i;
      break;
    }
  }
  if (apiIdx < 0) return content;

  // Array order must match file order (ascending idx): rows compute `end`
  // from sections[i + 1].idx, so any inversion produces negative ranges.
  const sections = [
    {
      name: 'Основное',
      desc: 'Авторизация и выбор токена, пагинация, лимиты, ошибки, файлы',
      idx: coreIdx,
    },
    { name: 'Частые задачи', desc: 'Ссылки на самые нужные страницы', idx: tasksIdx },
    {
      name: 'Просьбы без отдельного метода',
      desc: 'Чем закрыть задачу, для которой нет метода',
      idx: asksIdx,
    },
    { name: 'Своя интеграция', desc: 'Бот, токен, отправка, события, кнопки', idx: ownIdx },
    { name: 'SDK', desc: 'Типизированные клиенты для 6 языков', idx: sdkIdx },
    { name: 'CLI Quick Start', desc: 'Установка, команды, точечная справка по API', idx: cliIdx },
    { name: 'MCP-сервер', desc: 'Адрес, вход, доступ и инструменты MCP', idx: mcpIdx },
    {
      name: 'Скиллы',
      desc: 'Что знают скиллы, установка одной командой, плагин по желанию',
      idx: skillsIdx,
    },
    { name: 'Руководства', desc: 'Страницы-руководства (Markdown по `.md`)', idx: guidesIdx },
    {
      name: 'API-методы',
      desc: 'Методы API по разделам, методы приложений — в /api/llms.txt',
      idx: apiIdx,
    },
    { name: 'Обновления', desc: 'Журнал обновлений по датам', idx: updIdx },
    { name: 'Дополнительно', desc: 'Прочие ссылки и контакты', idx: addIdx },
  ];

  const head = [
    '',
    '## Document Map',
    '',
    '| Раздел | Описание | Строки |',
    '|--------|----------|--------|',
  ];
  const blockSize = head.length + sections.length + 1; // head + rows + trailing ''
  // content ends with a newline → split() yields a trailing '' that is not a
  // real line; exclude it so the last range end matches the actual file.
  const trailingEmpty = lines[lines.length - 1] === '' ? 1 : 0;
  const totalLines = lines.length + blockSize - trailingEmpty;

  // Document Map is inserted at ownIdx. Sections before that point keep
  // their original 1-based line; sections from ownIdx onward shift by
  // blockSize. For a section whose successor crosses the insertion
  // boundary, `end` clamps to ownIdx so its row doesn't swallow the
  // Document Map's own lines.
  const shift = (idx: number) => (idx >= ownIdx ? blockSize : 0);
  const rows = sections.map((s, i) => {
    const next = sections[i + 1];
    const start = s.idx + shift(s.idx) + 1;
    let end: number;
    if (next === undefined) {
      end = totalLines;
    } else if (s.idx < ownIdx && next.idx >= ownIdx) {
      end = ownIdx;
    } else {
      end = next.idx + shift(next.idx);
    }
    return `| ${s.name} | ${s.desc} | ${start}–${end} |`;
  });

  const blockLines = [...head, ...rows, ''];
  const newLines = [...lines.slice(0, ownIdx), ...blockLines, ...lines.slice(ownIdx)];
  return newLines.join('\n');
}

function generateLibraryRules(): string {
  return `# LIBRARY RULES

## Authentication
- All requests require Bearer token in Authorization header: \`Authorization: Bearer <TOKEN>\`
- Two token types: **personal** — acts as a person and sees exactly what that person sees; **bot** — acts as a service account, sees every open channel of the workspace plus the closed chats and threads the bot was added to
- Scopes decide which methods a token may call. They never widen the data beyond the boundary of the token type
- Get a personal token: Integrations → API, choosing its scopes. Get a bot token: Integrations → Bots, then the API tab of the bot, one token per purpose with its own scopes
- Which token: your own service, bot or CI → a bot token (by default any employee may create a bot). A script or agent acting as yourself → a personal token (by default only admins may create one). Notifications from an external system without code → an incoming webhook, one POST to the bot's webhook address with no token. Your app works with an employee's data → a token from that employee's authorization (OAuth). Full table (Russian): ${SITE_URL}/api/authorization.md#kakoy-token-vybrat
- Call the API from a server, a script or the CLI. The API answers cross-origin (CORS) requests only from Pachca's own web app, and a token in front-end code is readable by every visitor, so a web page sends its requests through your own backend
- Writing code against the API: read the pachca-api skill first, ${SITE_URL}/.well-known/skills/pachca-api/SKILL.md — token choice, the root key of a request body, responses of another shape, which ids are strings, UTC, pagination, limits and retries on one page
- A personal token issued in the interface does not expire; one obtained by \`pachca auth login\` lives an hour and renews itself
- MCP server: \`https://mcp.pachca.com/mcp\`, one tool per API method under the same rights as the token. Claude Code, Claude, VS Code, GitHub Copilot CLI, Codex and the ChatGPT desktop app (it shares the Codex setup) sign in through the browser (OAuth Client ID Metadata Document) and get a one-hour token that renews itself; other clients send a personal or bot token in \`Authorization: Bearer <TOKEN>\`. Setup per client: ${SITE_URL}/guides/mcp/connect.md (Russian), in English: ${SITE_URL}/skill.md and ${SITE_URL}/.well-known/skills/pachca/references/mcp-clients.md. Plugin with the server and skills: ${SITE_URL}/guides/ai-agents/plugin.md (Russian)
- Pachca plugin (MCP server and skills in one install): Claude Code — \`claude plugin marketplace add pachca/openapi --sparse .claude-plugin plugins\`, then \`claude plugin install pachca@pachca\`; Codex — \`codex plugin marketplace add pachca/openapi --sparse .agents/plugins --sparse plugins/pachca\`, then \`codex plugin add pachca@pachca\`; GitHub Copilot CLI and VS Code — \`copilot plugin marketplace add pachca/openapi\`, then \`copilot plugin install pachca@pachca\`; Cursor — \`agent plugin marketplace add https://github.com/pachca/openapi\`, then \`/plugin\` in an agent session, with a personal token in the \`PACHCA_TOKEN\` environment variable
- MCP access: there is no separate MCP permission. Connecting is decided by the same two workspace settings as API access: by default personal tokens and browser sign-in are open to admins only, while bots are created by employees too, so an employee can connect an agent with their bot's token. Full rule (Russian): ${SITE_URL}/api/authorization.md#kto-mozhet-sozdavat-tokeny, for admins: ${SITE_URL}/guides/agents-access.md
- Ways to work with Pachca: the REST API and SDKs for your own service, bot or CI, an incoming webhook for notifications without code, the CLI for scripts and agents with a terminal, the n8n node, the MCP server for agent apps and a bot for an agent that is called in Pachca chats. Which to pick for an integration (Russian): ${SITE_URL}/guides/bots/overview.md, for connecting an agent: ${SITE_URL}/guides/ai-agents/overview.md
- Custom apps inside Pachca (beta): a team tool with its own screens, database and bot, such as a task tracker, a time-off calendar, a CRM or requests with approval. An AI agent with a terminal on a computer (Claude Code, Codex, Cursor) builds it from one of eleven ready-made apps: \`npm create @pachca/app@latest <folder> -- --from <name>\`, then a workspace owner or administrator uploads it. A chat without a terminal cannot build an app, and Pachca has no Install or Create app button. Catalog with prompts: https://pachca.com/en/custom-apps/catalog.md. Steps for an agent (Russian): ${SITE_URL}/guides/apps/llms.txt, ready-made apps: ${SITE_URL}/guides/apps/examples.md, first app: ${SITE_URL}/guides/apps/quickstart.md, limits: ${SITE_URL}/guides/apps/capabilities.md. The Apps section is enabled on request: https://pachca.com/en/custom-apps
- What a token may do also follows the current role of its owner, checked on every request — lowering the role starts returning 403 without touching the token
- TypeScript SDK: \`const client = new PachcaClient("YOUR_TOKEN")\`
- Python SDK: \`client = PachcaClient("YOUR_TOKEN")\`

## Rate limits
- Sending messages (POST /messages): about 4 per second per chat, 30 requests per 5 seconds across all chats, and 7,500 messages per chat per rolling day from one sender. Hitting the daily cap pauses that chat for an hour and every further attempt doubles the pause. Editing and deleting messages fall under the general limit
- Reading messages (GET methods under /messages and GET /important_messages, one shared counter): about 10 per second per token. Marking and unmarking important (POST and DELETE /important_messages): about 30 per 5 seconds per token. Event history (GET /webhooks/events and GET /webhooks/events/stream): about 5 per 2 seconds per token. Other endpoints: about 50 per second per token
- Incoming webhooks: about 10 per second per webhook id (counted by the identifier in the path, e.g. \`/webhooks/user123\`)
- A \`429\` comes as ordinary JSON with the code \`rate_limit\` and a \`Retry-After\` header, from the per-second limits and the daily cap alike. Incoming webhooks answer \`429\` with plain text
- Retries: never wait less than \`Retry-After\` and add jitter upward only. Do not retry pauses longer than a minute (the daily cap, overload protection): return the error with \`Retry-After\` instead. Retry \`500\`, \`502\`, \`503\` and \`504\` with backoff and jitter, at most 3 times, and only for \`GET\`, \`HEAD\`, \`OPTIONS\`, \`PUT\` and \`DELETE\`: a \`POST\` after a \`5xx\` may already be applied, so it is never retried blind. A \`504\` with the code \`timeout\` is a search that did not finish in time: it comes back at once, and the same query would time out again. The SDK (@pachca/sdk, pachca-sdk), CLI and n8n node retry by these rules themselves

## Pagination
- Cursor-based: use \`limit\` (1–50, default 50) and \`cursor\` query parameters. Always set \`limit\` explicitly — do not rely on the default
- Response includes \`meta.paginate\` with \`next_page\`, \`prev_page\`, \`has_next\`, \`has_prev\`. In list methods these fields are ALWAYS present — even when \`data\` is empty. Cursors are never \`null\`
- \`next_page\` — cursor to advance forward. \`prev_page\` — cursor to poll for new records "above" the list. \`has_next\` / \`has_prev\` — booleans for whether more data exists in that direction
- End of data: \`has_next: false\` (forward) or \`has_prev: false\` (backward) — NOT an empty \`data\` array
- The number of items in \`data\` may be smaller than \`limit\`, including on intermediate pages — do not rely on the array length
- Cursors are opaque tokens — do not parse, construct by hand, or persist them across sessions
- Search endpoints (\`/search/users\`, \`/search/chats\`, \`/search/messages\`) have NO \`prev_page\`/\`has_next\`/\`has_prev\` — \`prev_page\` polling does not apply. Detect end by received count == \`total\` or an empty \`data\`. \`SearchPaginationMeta\` exposes only \`next_page\` and \`total\`
- TypeScript auto-pagination: \`client.users.listUsersAll()\` returns flat array of all results
- Python auto-pagination: \`await client.users.list_users_all()\` returns list of all results
- Available for: users, chats, messages, members, tags, reactions, reminders (\`client.tasks\`), audit events, webhook events

## Webhooks (Real-time Events)
- Create a bot in Pachca: Integrations → Bots → Create bot
- On the bot's Outgoing webhook tab, press Enable and give your URL
- Events (\`events\` values): \`message_new\`, \`message_update\`, \`message_delete\`, \`reaction_new\`, \`reaction_delete\`, \`button_click\` (also delivers form submissions to the bot that opened the form), \`chat_member_add\`, \`chat_member_remove\`, \`company_member_invite\`, \`company_member_confirm\`, \`company_member_suspend\`, \`company_member_activate\`, \`company_member_delete\`, \`company_member_update\`, \`message_link_shared\`, \`video_call_started\`, \`video_call_finished\`, \`video_call_recording_ready\`
- Most events come only from chats and threads where the bot is a member. Workspace member changes and links to the bot's domains come from the whole workspace
- New messages depend on \`trigger_on\`: \`all_messages\` or \`commands\` (the first word must equal one of \`commands\`). A new bot is in \`commands\` mode with an empty list and gets no messages until you change it. There is no mentions-only mode: take all messages and check for \`@bot_nickname\` in \`content\`
- Verify: HMAC-SHA256 of raw body with bot's Signing Secret
- Header: \`Pachca-Signature\` contains hex digest
- Replay protection: check \`webhook_timestamp\` within ±60 seconds of current time
- Alternative to webhooks: polling via GET /webhooks/events (enable "Save event history" on the Outgoing webhook tab, or \`events_history_enabled\` via the API when there is no URL at all)
- Delivery: Pachca waits 5 seconds for a response and retries (up to 3 times) only when it cannot connect. Error responses and timeouts are not retried — enable event history to pick up missed events
- IP allowlist: Pachca sends webhooks from \`37.200.70.177\`, \`185.209.115.174\` and \`135.106.159.61\`

## File Uploads (3-step process)
- Step 1: POST /uploads → get S3 presigned params (\`direct_url\`, \`key\`, \`policy\`, \`x-amz-signature\`, etc.)
- Step 2: POST to \`direct_url\` (external S3 URL, NOT a Pachca API endpoint) with multipart/form-data — all params + \`file\` as LAST field
- Step 3: Replace \`\${filename}\` in \`key\` with actual filename, include in message \`files\` array
- Note: \`direct_url\` is an external S3 presigned URL and does not require Authorization header

## User Status
- Get any user's status: GET /users/{id}/status → \`{ emoji, title, expires_at, is_away, away_message }\`
- Set own status: PUT /profile/status \`{ status: { emoji, title, expires_at, is_away, away_message } }\`
- Clear own status: DELETE /profile/status
- Admin can manage any user: PUT /users/{id}/status, DELETE /users/{id}/status
- No real-time presence webhooks — use polling with ≥60s interval for monitoring status changes

## Error Handling
- \`400\`: validation errors — \`{ errors: [{ key, value, message, code }] }\` with codes: \`blank\`, \`invalid\`, \`taken\`, \`too_short\`, \`too_long\`, \`not_a_number\`
- \`401\`: unauthorized — \`{ error, error_description }\` (OAuthError)
- \`403\`: forbidden — insufficient permissions. May return ApiError (business logic) or OAuthError: \`insufficient_scope\` (the token lacks the scope) or \`role_forbidden\` (the token has the scope, but the owner's current role does not allow the action — re-authorization will not help). On \`insufficient_scope\` the missing scope is in the \`WWW-Authenticate\` response header (\`scope="…"\`, RFC 6750) — read it from there instead of parsing the message text
- \`404\`: not found
- \`409\`: conflict (duplicate)
- \`422\`: unprocessable — \`{ errors: [{ key, value, message, code }] }\`
- \`429\`: rate limited — wait at least \`Retry-After\` and add jitter upward only, back off exponentially when the header is missing
- SDK auto-retries \`429\` on every method after \`Retry-After\`, when the pause is a minute or shorter. \`500\`, \`502\`, \`503\` and \`504\` are retried only for \`GET\`, \`HEAD\`, \`OPTIONS\`, \`PUT\` and \`DELETE\`, never for \`POST\`. A \`504\` with the code \`timeout\` (the search did not finish in time) comes back at once. At most 3 retries

## Idempotency and Reliability
- Pachca API operations are NOT idempotent by default — duplicate POST requests create duplicate resources
- Client-side deduplication: track request IDs, check before sending, store results with TTL
- Webhooks: a delivery is retried only on a connection failure (see Delivery above), so pick up missed events from the event history. An event occasionally arrives twice — handlers MUST be idempotent. Build the dedup key per event type from its fields and never include \`webhook_timestamp\`, which changes on every delivery attempt (Russian: ${SITE_URL}/guides/webhook/handler.md#idempotentnaya-obrabotka)
- For multi-step operations: implement compensating actions (saga pattern) for failure recovery
- Separate critical operations (create chat) from non-critical (send welcome message) with independent error handling

## SDK (Typed Clients for 6 Languages)
- Unified pattern: \`PachcaClient(token)\` → \`client.service.method(request)\`
- **Input**: path params and body fields (≤2) expand to method arguments; otherwise a single request object
- **Output**: if API response has a single \`data\` field, SDK returns its contents directly. If \`meta\` comes next to \`data\` (lists and the \`New chat\` method), SDK returns the whole response: \`data\` and \`meta\`
- Service, method, and field names match operationId and parameters from OpenAPI

| Language | Package | Install |
|----------|---------|---------|
| TypeScript | \`@pachca/sdk\` | \`npm install @pachca/sdk\` |
| Python | \`pachca-sdk\` | \`pip install pachca-sdk\` |
| Go | \`github.com/pachca/openapi/sdk/go/generated\` | \`go get github.com/pachca/openapi/sdk/go/generated\` |
| Kotlin | \`com.github.pachca:openapi\` | \`implementation("com.github.pachca:openapi:1.12.2")\`, repository \`maven("https://jitpack.io")\` |
| Swift | \`PachcaSDK\` | SPM: \`https://github.com/pachca/openapi\` |
| C# | \`Pachca.Sdk\` | \`dotnet add package Pachca.Sdk\` |

## CLI (Command-Line Interface)
- Zero-install: \`PACHCA_TOKEN=<TOKEN> npx -y @pachca/cli <command>\` (always latest). Or \`npm install -g @pachca/cli\`
- Every API endpoint is a typed command: \`pachca <section> <action> --flags\` (e.g. \`pachca messages create --entity-id=123 --content="Hi"\`)
- Non-interactive by default in pipes/CI: emits JSON, no prompts or spinner; a missing required flag returns an error instead of prompting
- Token via \`PACHCA_TOKEN\` env or \`--token\` flag — nothing is written to disk
- Branch on exit codes (\`0\` success, \`3\` forbidden, \`4\` not found); JSON errors carry a \`type\` field (\`PACHCA_AUTH_ERROR\`, \`PACHCA_VALIDATION_ERROR\`, …)
- **Per-endpoint docs on demand — you do not need to load this whole file.** To get just the endpoint you need:
  - \`npx -y @pachca/cli api ls\` — list every endpoint (\`METHOD PATH SUMMARY SCOPE\`; add \`--json\` for machine-readable)
  - \`npx -y @pachca/cli api <METHOD> <path> --describe\` — parameters, body, scope, equivalent typed command
  - \`npx -y @pachca/cli api <METHOD> <path> --spec\` — OpenAPI fragment (request/response schemas)
  - \`npx -y @pachca/cli api <METHOD> <path> --docs\` — full Markdown reference for that one endpoint
- Arbitrary request to any endpoint: \`npx -y @pachca/cli api <METHOD> <path> -f field=value\` (or \`-F\` typed, \`--input body.json\`, \`--data '{...}'\`)
- Any documentation page is also available as Markdown — append \`.md\` to its URL (e.g. \`${SITE_URL}/guides/webhook/overview.md\`) or send \`Accept: text/markdown\`
- Machine-readable spec: ${SITE_URL}/openapi.yaml (OpenAPI 3.0), Postman collection: ${SITE_URL}/pachca.postman_collection.json

`;
}

// SDK types that are valid exports but never appear in examples.json operation imports
const ALWAYS_VALID_SDK_IMPORTS = new Set(['PachcaClient', 'ApiError', 'OAuthError']);

/**
 * Build-time validation: extracts client.service.method() calls and SDK imports
 * from How-to Guide code blocks, validates them against examples.json data.
 * Throws on first batch of errors to fail the build with a clear message.
 */
function validateSdkCodeBlocks(sectionName: string, content: string): void {
  const tsSymbols = getValidSdkSymbols('typescript');
  const pySymbols = getValidSdkSymbols('python');

  const codeBlockRegex = /```(typescript|python)\n([\s\S]*?)```/g;
  const errors: string[] = [];

  let match;
  while ((match = codeBlockRegex.exec(content)) !== null) {
    const lang = match[1] as 'typescript' | 'python';
    const code = match[2];
    const symbols = lang === 'typescript' ? tsSymbols : pySymbols;

    // Validate client.service.method() calls
    const methodRegex = /client\.(\w+)\.(\w+)\s*\(/g;
    const hasMethodCalls = methodRegex.test(code);
    methodRegex.lastIndex = 0;

    let m;
    while ((m = methodRegex.exec(code)) !== null) {
      const [, service, method] = m;
      if (!symbols.methods.has(service)) {
        errors.push(
          `[${lang}] Unknown service: client.${service}.${method}() — valid services: ${[...symbols.methods.keys()].join(', ')}`
        );
      } else if (!symbols.methods.get(service)!.has(method)) {
        errors.push(
          `[${lang}] Unknown method: client.${service}.${method}() — valid for ${service}: ${[...symbols.methods.get(service)!].join(', ')}`
        );
      }
    }

    // Only validate imports in code blocks with actual SDK method calls
    // (skip showcase/reference blocks that just list all available types)
    if (!hasMethodCalls) continue;

    // Validate TypeScript SDK imports
    if (lang === 'typescript') {
      const importRegex = /import\s*\{([^}]+)\}\s*from\s*["']@pachca\/sdk["']/g;
      let im;
      while ((im = importRegex.exec(code)) !== null) {
        const names = im[1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const name of names) {
          if (!symbols.imports.has(name) && !ALWAYS_VALID_SDK_IMPORTS.has(name)) {
            errors.push(`[typescript] Unknown SDK import: ${name}`);
          }
        }
      }
    }

    // Validate Python SDK imports (single-line and parenthesized multiline)
    if (lang === 'python') {
      const pyImportRegex = /from\s+pachca\.models\s+import\s+(?:\(([\s\S]*?)\)|([^\n]+))/g;
      let im;
      while ((im = pyImportRegex.exec(code)) !== null) {
        const raw = im[1] || im[2];
        // Strip Python comments and extract only PascalCase type names
        const names = raw
          .split('\n')
          .map((line) => line.replace(/#.*/, ''))
          .join(',')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && /^[A-Z]/.test(s));
        for (const name of names) {
          if (!symbols.imports.has(name) && !ALWAYS_VALID_SDK_IMPORTS.has(name)) {
            errors.push(`[python] Unknown SDK import: ${name} from pachca.models`);
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `\n❌ SDK code validation failed in "${sectionName}"!\n` +
        `The following SDK symbols don't match examples.json:\n\n` +
        errors.map((e) => `  • ${e}`).join('\n') +
        `\n\nFix the code or update the SDK.\n`
    );
  }
}

function generateHowToGuides(): string {
  let content = '# How-to Guides\n\n';

  // Q1: Auth + TypeScript SDK
  content += `## How to authenticate with the API

All API requests require a Bearer token in the Authorization header.

### curl
\`\`\`bash
curl -H "Authorization: Bearer YOUR_TOKEN" https://api.pachca.com/api/shared/v1/users
\`\`\`

### TypeScript SDK
\`\`\`typescript
import { PachcaClient } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")
const profile = await client.profile.getProfile()
console.log(profile.id, profile.firstName)
\`\`\`

### Python SDK
\`\`\`python
from pachca.client import PachcaClient

client = PachcaClient("YOUR_TOKEN")
profile = await client.profile.get_profile()
print(profile.id, profile.first_name)
\`\`\`

Token types: **admin** (full access, get in Integrations → API), **bot** (messaging + webhooks, API tab of the bot in Integrations → Bots), **user** (limited).

`;

  // Q2: Pagination SDK
  content += `## How to paginate through results

### TypeScript SDK — auto-pagination
\`\`\`typescript
// Returns all results as a flat array (handles cursors automatically)
const allUsers = await client.users.listUsersAll()
console.log(\`Total: \${allUsers.length}\`)

// Manual pagination with cursor control using has_next
let cursor: string | undefined
let hasNext = true
while (hasNext) {
  const response = await client.users.listUsers({ limit: 50, cursor })
  for (const user of response.data) {
    console.log(user.firstName, user.lastName)
  }
  cursor = response.meta.paginate.nextPage
  hasNext = response.meta.paginate.hasNext
}
\`\`\`

### Python SDK — auto-pagination
\`\`\`python
# Returns all results as a list (handles cursors automatically)
all_users = await client.users.list_users_all()
print(f"Total: {len(all_users)}")

# Manual pagination with cursor control using has_next
from pachca.models import ListUsersParams

cursor = None
has_next = True
while has_next:
    response = await client.users.list_users(ListUsersParams(limit=50, cursor=cursor))
    for user in response.data:
        print(user.first_name, user.last_name)
    cursor = response.meta.paginate.next_page
    has_next = response.meta.paginate.has_next
\`\`\`

Auto-pagination methods: \`listUsersAll()\`, \`listChatsAll()\`, \`listChatMessagesAll()\`, \`listMembersAll()\`, \`listTagsAll()\`, \`listTasksAll()\`, \`searchMessagesAll()\`, \`searchChatsAll()\`, \`searchUsersAll()\`, \`listReactionsAll()\`, \`getAuditEventsAll()\`, \`getWebhookEventsAll()\`.

### Polling new data with prev_page

Use the \`prev_page\` cursor to efficiently poll for new records that appear "above" the list (newer than your first page) without refetching everything:

\`\`\`typescript
// Initial fetch — save prev_page
const initial = await client.chats.listChats({ limit: 50 })
let prevCursor = initial.meta.paginate.prevPage
const chats = new Map(initial.data.map(c => [c.id, c]))

// Poll periodically — drain newer records via prev_page until has_prev is false
setInterval(async () => {
  let hasPrev = true
  while (hasPrev) {
    const response = await client.chats.listChats({ limit: 50, cursor: prevCursor })
    // Deduplicate by id — records may reappear if their sort field changed
    for (const chat of response.data) {
      chats.set(chat.id, chat)
    }
    prevCursor = response.meta.paginate.prevPage
    hasPrev = response.meta.paginate.hasPrev
  }
}, 5000)
\`\`\`

`;

  // Q4: Create chat + add members (SDK)
  content += `## How to create chats and manage members

### TypeScript SDK
\`\`\`typescript
import { PachcaClient, MessageEntityType } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")

// Create a group chat with initial members: the chat comes in data
const { data: chat, meta } = await client.chats.createChat({
  chat: { name: "Project Discussion", memberIds: [1, 2, 3], channel: false, public: false }
})
console.log("Created chat:", chat.id, chat.name)
// IDs from memberIds that could not be added (not in the workspace, suspended or deleted)
console.log("Not added:", meta.notFoundMemberIds)

// Add more members later
await client.members.addMembers(chat.id, { memberIds: [4, 5] })

// Remove a member
await client.members.removeMember(chat.id, 5)

// List current members
const members = await client.members.listMembersAll(chat.id)
console.log("Members:", members.map(m => m.firstName))

// Send a message to the chat
await client.messages.createMessage({
  message: { entityType: MessageEntityType.Discussion, entityId: chat.id, content: "Welcome everyone!" }
})
\`\`\`

### Python SDK
\`\`\`python
from pachca.client import PachcaClient
from pachca.models import ChatCreateRequest, ChatCreateRequestChat, MessageCreateRequest, MessageCreateRequestMessage, AddMembersRequest

client = PachcaClient("YOUR_TOKEN")

# Create a group chat with initial members: the chat comes in data
response = await client.chats.create_chat(ChatCreateRequest(
    chat=ChatCreateRequestChat(name="Project Discussion", member_ids=[1, 2, 3], channel=False, public=False)
))
chat = response.data
print("Created chat:", chat.id, chat.name)
# IDs from member_ids that could not be added (not in the workspace, suspended or deleted)
print("Not added:", response.meta.not_found_member_ids)

# Add more members later
await client.members.add_members(chat.id, AddMembersRequest(member_ids=[4, 5]))

# List current members
members = await client.members.list_members_all(chat.id)

# Send a message to the chat
await client.messages.create_message(MessageCreateRequest(
    message=MessageCreateRequestMessage(entity_type="discussion", entity_id=chat.id, content="Welcome everyone!")
))
\`\`\`

Chat types: \`channel: true\` creates a channel (one-way announcements), \`channel: false\` creates a group chat (everyone can write). \`public: true\` makes it visible to all workspace members.

`;

  // Q3+Q7: Webhooks
  content += `## How to set up webhooks for real-time updates

### Step-by-step setup
1. Create a bot in Pachca: **Integrations** → **Bots** → **Create bot**
2. On the bot's **Outgoing webhook** tab press **Enable** and set your HTTPS URL
3. Copy the **Signing Secret** for signature verification
4. Select event types: new messages, reactions, button presses, form submissions, etc.
5. Add the bot to chats where you want to receive events (company member changes and links on the bot's domains arrive without adding it to a chat)

### TypeScript webhook handler (Express.js)
\`\`\`typescript
import express from "express"
import crypto from "crypto"

const SIGNING_SECRET = "your_signing_secret" // Bot card → Outgoing webhook → Signing secret
const app = express()

app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  // Step 1: Verify HMAC-SHA256 signature, compared in constant time
  const expected = crypto.createHmac("sha256", SIGNING_SECRET).update(req.body).digest()
  const received = Buffer.from(String(req.headers["pachca-signature"] ?? ""), "hex")
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return res.status(401).send("Invalid signature")
  }

  // Step 2: Check timestamp for replay protection (±60 seconds)
  const event = JSON.parse(req.body.toString())
  if (Math.abs(Date.now() / 1000 - event.webhook_timestamp) > 60) {
    return res.status(401).send("Expired event")
  }

  // Step 3: Process event by type
  switch (event.type) {
    case "message":
      if (event.event === "new") console.log("New message:", event.content, "from user:", event.user_id)
      if (event.event === "update") console.log("Message edited:", event.id)
      if (event.event === "delete") console.log("Message deleted:", event.id)
      break
    case "reaction":
      console.log(event.event === "new" ? "Reaction added:" : "Reaction removed:", event.code)
      break
    case "button":
      console.log("Button pressed:", event.data, "by user:", event.user_id)
      // Use event.trigger_id within 3 seconds to open a form
      break
    case "view":
      console.log("Form submitted:", event.data) // field values by block name
      break
  }

  res.status(200).send("OK")
})
app.listen(3000)
\`\`\`

### Python webhook handler (Flask)
\`\`\`python
import hmac, hashlib, json, time
from flask import Flask, request, abort

SIGNING_SECRET = "your_signing_secret"  # Bot card → Outgoing webhook → Signing secret
app = Flask(__name__)

@app.route("/webhook", methods=["POST"])
def webhook():
    raw_body = request.get_data()

    # Step 1: Verify HMAC-SHA256 signature
    expected = hmac.new(SIGNING_SECRET.encode(), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, request.headers.get("Pachca-Signature", "")):
        abort(401)

    # Step 2: Check timestamp for replay protection
    event = json.loads(raw_body)
    if abs(time.time() - event["webhook_timestamp"]) > 60:
        abort(401)

    # Step 3: Process event by type
    if event["type"] == "message" and event["event"] == "new":
        print("New message:", event["content"], "from user:", event["user_id"])
    elif event["type"] == "button":
        print("Button pressed:", event["data"])

    return "OK", 200
\`\`\`

### Webhook event types
| Event type | Description | Fields |
|-----------|-------------|--------|
| message (new) | New message in chat | id, content, user_id, chat_id, entity_type, entity_id, created_at, url |
| message (update) | Message edited | id, content, user_id, chat_id |
| message (delete) | Message deleted | id, user_id, chat_id |
| reaction (new/delete) | Reaction added/removed | message_id, user_id, code, name, chat_id |
| button (click) | Button pressed | message_id, user_id, data, trigger_id, chat_id |
| view (submit) | Form submitted | data (form field values), callback_id, private_metadata, view_id, submit_id, user_id, chat_id |
| chat_member (add/remove) | Members added to or removed from a chat or thread | chat_id, thread_id, user_ids |
| company_member (invite/confirm/update/suspend/activate/delete) | Workspace member changes | user_ids (no chat needed) |
| message (link_shared) | Link on one of the bot's domains shared anywhere in the workspace | links, message_id, chat_id, user_id |

### Alternative: Polling (when webhook URL is not available)
Enable "Save event history" on the bot's Outgoing webhook tab (or \`events_history_enabled\` via the API when there is no URL at all), then poll:
\`\`\`typescript
// Poll for events periodically
const events = await client.bots.getWebhookEvents()
for (const event of events.data) {
  processEvent(event)
  await client.bots.deleteWebhookEvent(event.id) // Remove processed event
}
\`\`\`

`;

  // Q5: Rate limiting + retry
  content += `## How to handle rate limits and implement retry logic

Both SDKs handle retry automatically, at most 3 retries. \`429\` is retried on every method after \`Retry-After\`, when the pause is a minute or shorter. \`500\`, \`502\`, \`503\` and \`504\` are retried with backoff only for \`GET\`, \`HEAD\`, \`OPTIONS\`, \`PUT\` and \`DELETE\`: a \`POST\` (sending a message, creating a chat) is never retried after a \`5xx\`, because it may already be applied. A \`504\` with the code \`timeout\` (the search did not finish in time) comes back at once. No extra code needed:

### TypeScript SDK
\`\`\`typescript
import { PachcaClient, ApiError } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")

// SDK retries 429 on every method, and 500/502/503/504 on GET, HEAD, OPTIONS, PUT and DELETE
// Just call methods normally — retries are transparent
const users = await client.users.listUsersAll()

// A POST is not retried after a 5xx: ApiError is thrown at once, and the message may already be sent
try {
  await client.messages.createMessage({
    message: { entityId: 12345, content: "Hello" }
  })
} catch (error) {
  if (error instanceof ApiError) {
    // After a 429 the error comes when the retries run out or the pause is longer than a minute — check error.errors for details
    for (const e of error.errors ?? []) {
      console.error(e.key, e.message)
    }
  }
}
\`\`\`

### Python SDK
\`\`\`python
from pachca.client import PachcaClient
from pachca.models import ApiError

client = PachcaClient("YOUR_TOKEN")

# SDK retries 429 on every method, and 500/502/503/504 on GET, HEAD, OPTIONS, PUT and DELETE
# Just call methods normally — retries are transparent
users = await client.users.list_users_all()

# A POST is not retried after a 5xx: ApiError is raised at once, and the message may already be sent
try:
    await client.messages.create_message(request)
except ApiError as e:
    # After a 429 the error comes when the retries run out or the pause is longer than a minute — check e.errors for details
    for err in e.errors:
        print(err.key, err.message)
\`\`\`

Rate limits by endpoint category:
- Messages send/edit/delete: ~4 req/sec per chat (burst: 30/sec for 5s)
- Messages read: ~10 req/sec per token
- All other endpoints: ~50 req/sec per token
- Webhook events read (GET /webhooks/events): ~5 req / 2 sec per token
- Incoming webhooks: ~10 req/sec per webhook id (counted by path identifier)
- On 429: SDK respects \`Retry-After\` header automatically. A pause longer than a minute (the daily cap, overload protection) is not waited out: the error comes back with \`Retry-After\`

`;

  // Q6: File upload
  content += `## How to upload files and attach to messages

File upload is a 3-step process: get presigned params → upload to S3 → attach to message.

### TypeScript SDK
\`\`\`typescript
import { PachcaClient, FileType } from "@pachca/sdk"
import fs from "fs"
import path from "path"

const client = new PachcaClient("YOUR_TOKEN")

const filePath = "./report.pdf"
const fileName = path.basename(filePath)
const fileBuffer = fs.readFileSync(filePath)

// Step 1: Get S3 presigned upload parameters, put the file name into the key
const params = await client.files.getUploadParams()
const fileKey = params.key.replace("${'$'}{filename}", fileName)

// Step 2: Upload file to S3 (direct_url is an external presigned URL, not Pachca API)
// A workspace gets acl or bucket, depending on its storage: both are optional
await client.files.uploadFile(params.directUrl, {
  contentDisposition: params.contentDisposition,
  acl: params.acl,
  policy: params.policy,
  xAmzCredential: params.xAmzCredential,
  xAmzAlgorithm: params.xAmzAlgorithm,
  xAmzDate: params.xAmzDate,
  xAmzSignature: params.xAmzSignature,
  key: fileKey,
  bucket: params.bucket,
  file: new File([fileBuffer], fileName)
})

// Step 3: Attach file to message
await client.messages.createMessage({
  message: {
    entityId: 12345,
    content: "Report attached",
    files: [{ key: fileKey, name: fileName, fileType: FileType.File, size: fileBuffer.length }]
  }
})
\`\`\`

### Python SDK
\`\`\`python
from pachca.client import PachcaClient
from pachca.models import (
    FileUploadRequest, MessageCreateRequest, MessageCreateRequestMessage,
    MessageCreateRequestFile, FileType
)
import os

client = PachcaClient("YOUR_TOKEN")

file_path = "report.pdf"
file_name = os.path.basename(file_path)

# Step 1: Get S3 presigned upload parameters, put the file name into the key
params = await client.files.get_upload_params()
file_key = params.key.replace("${'$'}{filename}", file_name)

# Step 2: Upload file to S3 (direct_url is an external presigned URL, not Pachca API)
# A workspace gets acl or bucket, depending on its storage: both are optional
with open(file_path, "rb") as f:
    await client.files.upload_file(
        direct_url=params.direct_url,
        request=FileUploadRequest(
            content_disposition=params.content_disposition,
            acl=params.acl,
            policy=params.policy,
            x_amz_credential=params.x_amz_credential,
            x_amz_algorithm=params.x_amz_algorithm,
            x_amz_date=params.x_amz_date,
            x_amz_signature=params.x_amz_signature,
            key=file_key,
            bucket=params.bucket,
            file=f.read()
        )
    )

# Step 3: Attach file to message
await client.messages.create_message(MessageCreateRequest(
    message=MessageCreateRequestMessage(
        entity_id=12345,
        content="Report attached",
        files=[MessageCreateRequestFile(key=file_key, name=file_name, file_type=FileType.FILE, size=os.path.getsize(file_path))]
    )
))
\`\`\`

File types: \`FileType.File\` / \`FileType.FILE\` (any file), \`FileType.Image\` / \`FileType.IMAGE\` (add \`width\` and \`height\`).

`;

  // Q8: User status + presence
  content += `## How to monitor user status and presence

### TypeScript SDK
\`\`\`typescript
import { PachcaClient } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")

// Get any user's status
const status = await client.users.getUserStatus(userId)
console.log(status.emoji, status.title, status.isAway, status.awayMessage)

// Set your own status
await client.profile.updateStatus({
  status: { emoji: "🏖️", title: "On vacation", isAway: true, awayMessage: "Back on Monday" }
})

// Set status with expiration
await client.profile.updateStatus({
  status: { emoji: "🍽️", title: "Lunch break", expiresAt: new Date(Date.now() + 3600000).toISOString() }
})

// Clear your status
await client.profile.deleteStatus()
\`\`\`

### Python SDK
\`\`\`python
from pachca.client import PachcaClient
from pachca.models import StatusUpdateRequest, StatusUpdateRequestStatus

client = PachcaClient("YOUR_TOKEN")

# Get any user's status
status = await client.users.get_user_status(user_id)
print(status.emoji, status.title, status.is_away, status.away_message)

# Set your own status
await client.profile.update_status(StatusUpdateRequest(
    status=StatusUpdateRequestStatus(emoji="🏖️", title="On vacation", is_away=True, away_message="Back on Monday")
))

# Clear your status
await client.profile.delete_status()
\`\`\`

### Polling pattern for monitoring status changes
Pachca does not provide real-time webhooks for status/presence changes. Use polling with caching:

\`\`\`typescript
const cache = new Map<number, { status: any; fetchedAt: number }>()
const CACHE_TTL = 60_000 // Minimum 60 seconds between polls per user

async function getUserPresence(userId: number) {
  const cached = cache.get(userId)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) return cached.status
  const status = await client.users.getUserStatus(userId)
  cache.set(userId, { status, fetchedAt: Date.now() })
  return status
}

// Batch refresh for a team
async function refreshTeamPresences(userIds: number[]) {
  const results = []
  for (const id of userIds) {
    cache.delete(id)
    results.push(await getUserPresence(id))
  }
  return results
}
\`\`\`

Status fields: \`emoji\` (string), \`title\` (string), \`expires_at\` (ISO datetime or null), \`is_away\` (boolean), \`away_message\` (string). Admin can manage any user's status via PUT/DELETE /users/{id}/status.

`;

  // Q10: Idempotency, eventual consistency, saga pattern
  content += `## How to handle idempotency and partial failures in multi-service workflows

Pachca API is **NOT idempotent** — duplicate POST requests create duplicate resources. A webhook event occasionally arrives twice, and a delivery is retried only on a connection failure, so missed events come from the event history. Both require explicit handling in distributed systems.

### 1. Client-side request deduplication

\`\`\`typescript
import { PachcaClient, ApiError } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")

// Idempotency layer: track requests to prevent duplicates
const requestLog = new Map<string, { result: any; expiresAt: number }>()
const DEDUP_TTL = 300_000 // 5 minutes

async function idempotentCreateMessage(idempotencyKey: string, entityId: number, content: string) {
  // Check if this request was already processed
  const existing = requestLog.get(idempotencyKey)
  if (existing && Date.now() < existing.expiresAt) {
    return existing.result // Return cached result, no duplicate created
  }

  const result = await client.messages.createMessage({
    message: { entityId, content }
  })

  // Cache result with TTL for deduplication window
  requestLog.set(idempotencyKey, { result, expiresAt: Date.now() + DEDUP_TTL })
  return result
}

// Usage: same key = same result, no duplicate message
await idempotentCreateMessage("onboard-user-42", chatId, "Welcome!")
await idempotentCreateMessage("onboard-user-42", chatId, "Welcome!") // returns cached, no duplicate
\`\`\`

### 2. Webhook event deduplication

\`\`\`typescript
// The same event may occasionally arrive twice
const processedEvents = new Set<string>()

// The key is built from the fields that tell one event from another, per type.
// Never include webhook_timestamp: it changes on every delivery attempt
function getEventKey(e: any): string {
  const base = \`\${e.type}:\${e.event}\`
  switch (e.type) {
    case "message":
      if (e.event === "link_shared") return \`\${base}:\${e.message_id}:\${e.links.map((l: any) => l.url).join(",")}\`
      if (e.event === "update") return \`\${base}:\${e.id}:\${e.changed_at}\`
      return \`\${base}:\${e.id}\`
    case "reaction":
      return \`\${base}:\${e.message_id}:\${e.user_id}:\${e.code}:\${e.created_at}\`
    case "button":
      return \`\${base}:\${e.trigger_id}\` // new on every press
    case "view":
      return \`\${base}:\${e.submit_id}\` // new on every submit attempt
    case "chat_member":
      return \`\${base}:\${e.chat_id}:\${e.thread_id}:\${e.user_ids.join(",")}:\${e.created_at}\`
    case "company_member":
      return \`\${base}:\${e.user_ids.join(",")}:\${e.created_at}\`
    case "video_call":
      return \`\${base}:\${e.video_room_id}:\${e.recording_id ?? ""}\`
    default:
      return \`\${base}:\${e.id ?? e.message_id}\`
  }
}

function handleWebhookEvent(event: any) {
  const eventKey = getEventKey(event)

  if (processedEvents.has(eventKey)) {
    return // Already processed, skip duplicate
  }
  processedEvents.add(eventKey)

  // Process event (idempotent handler)
  switch (event.type) {
    case "message":
      syncMessageToExternalSystem(event)
      break
    case "button":
      handleButtonPress(event)
      break
  }
}
\`\`\`

### 3. Saga pattern for multi-step operations

\`\`\`typescript
import { PachcaClient, MessageEntityType } from "@pachca/sdk"

const client = new PachcaClient("YOUR_TOKEN")

// Saga: create project workspace (chat + members + welcome message + reminder)
// Each step has a compensating action for rollback on failure

interface SagaStep {
  name: string
  execute: () => Promise<any>
  compensate: (result: any) => Promise<void>
}

async function executeSaga(steps: SagaStep[]) {
  const completed: { step: SagaStep; result: any }[] = []

  for (const step of steps) {
    try {
      const result = await step.execute()
      completed.push({ step, result })
    } catch (error) {
      console.error(\`Saga failed at step "\${step.name}":\`, error)

      // Compensate in reverse order (undo completed steps)
      for (const { step: completedStep, result } of completed.reverse()) {
        try {
          await completedStep.compensate(result)
          console.log(\`Compensated: \${completedStep.name}\`)
        } catch (compensateError) {
          // Log for manual intervention — compensation itself failed
          console.error(\`CRITICAL: Failed to compensate "\${completedStep.name}":\`, compensateError)
        }
      }
      throw new Error(\`Saga rolled back at step "\${step.name}"\`)
    }
  }

  return completed.map(c => c.result)
}

// Define saga steps with compensating actions
async function createProjectWorkspace(projectName: string, memberIds: number[]) {
  let chatId: number

  const steps: SagaStep[] = [
    {
      name: "create-chat",
      execute: async () => {
        const { data: chat } = await client.chats.createChat({
          chat: { name: projectName, memberIds, channel: false, public: false }
        })
        chatId = chat.id
        return chat
      },
      compensate: async (chat) => {
        // No delete chat API — archive instead
        await client.chats.archiveChat(chat.id)
      },
    },
    {
      name: "send-welcome",
      execute: async () => {
        return await client.messages.createMessage({
          message: {
            entityType: MessageEntityType.Discussion,
            entityId: chatId,
            content: \`Project **\${projectName}** workspace created!\`
          }
        })
      },
      compensate: async (message) => {
        await client.messages.deleteMessage(message.id)
      },
    },
    {
      name: "create-task",
      execute: async () => {
        return await client.tasks.createTask({
          task: { kind: "reminder", content: \`Set up \${projectName}\`, performerIds: memberIds }
        })
      },
      compensate: async (task) => {
        await client.tasks.deleteTask(task.id)
      },
    },
  ]

  return executeSaga(steps)
}
\`\`\`

### 4. State reconciliation across microservices

\`\`\`typescript
// Periodic reconciliation: ensure external system matches Pachca state
async function reconcileUsers(externalDb: Map<number, any>) {
  const pachcaUsers = await client.users.listUsersAll()

  for (const user of pachcaUsers) {
    const external = externalDb.get(user.id)
    if (!external) {
      // User exists in Pachca but not in external system — sync
      await syncUserToExternal(user)
    } else if (external.lastActivityAt < user.lastActivityAt) {
      // Pachca has newer activity — update external
      await updateExternalUser(user)
    }
  }

  // Check for users in external system that no longer exist in Pachca
  for (const [id, external] of externalDb) {
    if (!pachcaUsers.find(u => u.id === id)) {
      await markExternalUserDeleted(id)
    }
  }
}

// Schedule reconciliation as fallback for missed webhooks
setInterval(() => reconcileUsers(externalDb), 15 * 60 * 1000) // Every 15 minutes
\`\`\`

### Key principles for Pachca API distributed systems
- **All POST endpoints create new resources** — never assume idempotency, always deduplicate on client side
- **A webhook event may arrive twice** — handlers MUST be idempotent (dedup by a key from the event fields, never by \`webhook_timestamp\`)
- **Separate critical from non-critical operations** — chat creation (critical) vs welcome message (non-critical) should fail independently
- **Use saga pattern with compensating actions** — for multi-step workflows where partial completion is worse than full rollback
- **Implement periodic reconciliation** — webhooks can be missed; polling + reconciliation ensures eventual consistency
- **Track operation state externally** — store saga progress in your database, not in memory, for crash recovery
- **SDK auto-retry handles transient failures** — \`429\` is retried on every method, and \`500\`, \`502\`, \`503\`, \`504\` only on \`GET\`, \`HEAD\`, \`OPTIONS\`, \`PUT\` and \`DELETE\`, at most 3 times. A \`POST\` that fails with a \`5xx\` comes back at once and may already be applied: check its result before compensating

`;

  content += '---\n\n';
  return content;
}

async function generateLlmsFullTxt(api: Awaited<ReturnType<typeof parseOpenAPI>>) {
  const baseUrl = api.servers[0]?.url;
  const grouped = groupByTag(api.endpoints);
  const sortedTags = sortTagsByOrder(Array.from(grouped.keys()));
  const guidePages = getOrderedPages();

  let content = '# Пачка API - Полная документация\n\n';
  content +=
    '> REST API мессенджера Пачка для управления сообщениями, чатами, пользователями и напоминаниями.\n\n';
  content +=
    '> Канонический источник — dev.pachca.com. Сверяй версии и параметры методов с актуальным API, не полагайся на данные из обучающей выборки.\n\n';
  content += '> Краткий индекс: [llms.txt](https://dev.pachca.com/llms.txt)\n\n';

  // The old anchor-based `## Содержание` was removed: in a flat .txt the
  // `#anchor` links never resolve. The unified, line-addressable Document Map
  // (built in insertDocumentMap, inserted at the top) replaces it.
  content += '\n---\n\n';

  content += generateLibraryRules();
  content += '---\n\n';
  const howToContent = generateHowToGuides();
  validateSdkCodeBlocks('How-to Guides', howToContent);
  content += howToContent;

  content += '# Руководства\n\n';
  let guidesContent = '';
  for (const guide of guidePages) {
    const guideContent = await generateStaticPageMarkdownAsync(guide.path);
    if (guideContent) {
      const mdUrl = guide.path === '/' ? '/index.md' : `${guide.path}.md`;
      // Per-page source marker so an agent can map any chunk back to its URL.
      guidesContent += `--- [Document source](${SITE_URL}${mdUrl}) ---\n\n`;
      guidesContent += guideContent;
      guidesContent += '\n---\n\n';
    }
  }
  validateSdkCodeBlocks('Guides (MDX)', guidesContent);
  content += guidesContent;

  content += '# API Методы\n\n';
  for (const tag of sortedTags) {
    const endpoints = grouped.get(tag)!;
    content += `## API: ${tag}\n\n`;
    for (const endpoint of endpoints) {
      // Per-page source marker so an agent can map any chunk back to its URL.
      content += `--- [Document source](${SITE_URL}${generateUrlFromOperation(endpoint)}.md) ---\n\n`;
      const endpointMarkdown = generateEndpointMarkdown(endpoint, baseUrl);
      content += endpointMarkdown;

      // Add TypeScript and Python SDK examples for each endpoint
      const sdkExamples = getSdkExamples(endpoint.id);
      if (sdkExamples.typescript || sdkExamples.python) {
        content += '\n## SDK примеры\n';
        if (sdkExamples.typescript) {
          content += '\n### TypeScript\n\n```typescript\n' + sdkExamples.typescript + '\n```\n';
        }
        if (sdkExamples.python) {
          content += '\n### Python\n\n```python\n' + sdkExamples.python + '\n```\n';
        }
      }

      content += '\n---\n\n';
    }
  }

  content += '## Дополнительная информация\n\n';
  content += '- **Веб-сайт**: https://pachca.com/\n';
  content += '- **Получить помощь**: team@pachca.com\n\n';
  content += '---\n\n';
  content += '_Документация автоматически сгенерирована из OpenAPI спецификации_\n';

  // Post-process: insert Document Map with calculated line ranges
  content = insertDocumentMap(content);

  return content;
}

/**
 * Post-process: build a single line-addressable Document Map (replaces the
 * old anchor TOC) and insert it at the top, before `# LIBRARY RULES`.
 * Coarse parent rows + nested child rows per guide and per API tag, all with
 * real line ranges. Detection is by exact headers (`# …`, `## API: …`) plus
 * code-fence-aware scanning for guide H1s, so it never picks up `#` comments
 * inside code blocks.
 */
function insertDocumentMap(content: string): string {
  const lines = content.split('\n');
  const idxOf = (h: string) => lines.indexOf(h);

  const libIdx = idxOf('# LIBRARY RULES');
  const howIdx = idxOf('# How-to Guides');
  const guidesIdx = idxOf('# Руководства');
  const apiIdx = idxOf('# API Методы');
  const footIdx = idxOf('## Дополнительная информация');
  if ([libIdx, howIdx, guidesIdx, apiIdx, footIdx].some((i) => i < 0)) return content;
  if (!(libIdx < howIdx && howIdx < guidesIdx && guidesIdx < apiIdx && apiIdx < footIdx))
    return content;

  // Per-guide: guide pages are separated by a `---` line; each begins with a
  // single-`#` H1. Track code fences so `# comment` lines inside ``` blocks
  // never count. The first H1 after the section header / a `---` separator is
  // the guide title.
  const guides: { title: string; idx: number }[] = [];
  let fence = false;
  let expectGuide = true; // right after `# Руководства`
  for (let i = guidesIdx + 1; i < apiIdx; i++) {
    const l = lines[i];
    if (l.trimStart().startsWith('```')) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    if (l === '---') {
      expectGuide = true;
      continue;
    }
    if (expectGuide && l.startsWith('# ') && !l.startsWith('## ')) {
      guides.push({ title: l.slice(2).trim(), idx: i });
      expectGuide = false;
    }
  }

  // Per-tag: `## API: <tag>` headers between API Методы and the footer.
  const tags: { tag: string; idx: number }[] = [];
  for (let i = apiIdx + 1; i < footIdx; i++) {
    if (lines[i].startsWith('## API: ')) tags.push({ tag: lines[i].slice(8), idx: i });
  }

  // Map block. Row count is fixed by the inputs, so its line count (and thus
  // the shift applied to every section below it) is known up front.
  const headRows = ['', '## Document Map', '', '| Раздел | Строки |', '|--------|--------|'];
  const rowCount = 4 + guides.length + tags.length; // 4 coarse parents + children
  const blockSize = headRows.length + rowCount + 1; // + rows + trailing ''
  // All sections sit after the insertion point, so every line shifts by the
  // inserted block size. L() = final 1-based line for a pre-insertion index.
  const L = (i: number) => i + 1 + blockSize;

  const rows: string[] = [];
  rows.push(
    `| LIBRARY RULES — правила: auth, пагинация, лимиты, ошибки, SDK | ${L(libIdx)}–${L(howIdx) - 1} |`
  );
  rows.push(
    `| How-to Guides — рецепты задач с кодом TS/Python | ${L(howIdx)}–${L(guidesIdx) - 1} |`
  );
  rows.push(
    `| Руководства — гайды: приложения, SDK, вебхуки, боты, формы, n8n, CLI | ${L(guidesIdx)}–${L(apiIdx) - 1} |`
  );
  for (let k = 0; k < guides.length; k++) {
    const end = k < guides.length - 1 ? L(guides[k + 1].idx) - 1 : L(apiIdx) - 1;
    rows.push(`| · ${guides[k].title} | ${L(guides[k].idx)}–${end} |`);
  }
  rows.push(
    `| API-методы — все эндпоинты со схемами и примерами | ${L(apiIdx)}–${L(footIdx) - 1} |`
  );
  for (let j = 0; j < tags.length; j++) {
    const end = j < tags.length - 1 ? L(tags[j + 1].idx) - 1 : L(footIdx) - 1;
    rows.push(`| · ${tags[j].tag} | ${L(tags[j].idx)}–${end} |`);
  }

  const block = [...headRows, ...rows, ''];
  const out = [...lines.slice(0, libIdx), ...block, ...lines.slice(libIdx)];
  return out.join('\n');
}

function generatePostmanCollection(api: Awaited<ReturnType<typeof parseOpenAPI>>) {
  const baseUrl = api.servers[0]?.url ?? 'https://api.pachca.com/api/shared/v1';
  const grouped = groupByTag(api.endpoints);
  const sortedTags = sortTagsByOrder(Array.from(grouped.keys()));

  interface PostmanVariable {
    key: string;
    value: string;
    type?: string;
  }
  interface PostmanUrl {
    raw: string;
    host: string[];
    path: string[];
    variable?: PostmanVariable[];
    query?: { key: string; value: string }[];
  }
  interface PostmanHeader {
    key: string;
    value: string;
  }
  interface PostmanBody {
    mode: string;
    raw: string;
    options: { raw: { language: string } };
  }
  interface PostmanRequest {
    method: string;
    header: PostmanHeader[];
    url: PostmanUrl;
    body?: PostmanBody;
  }
  interface PostmanItem {
    name: string;
    request: PostmanRequest;
  }
  interface PostmanFolder {
    name: string;
    item: PostmanItem[];
  }

  function buildUrl(endpointPath: string): PostmanUrl {
    // Replace {param} with :param for Postman style
    const postmanPath = endpointPath.replace(/\{([^}]+)\}/g, ':$1');
    const pathSegments = postmanPath.split('/').filter(Boolean);
    const pathVariables = [...endpointPath.matchAll(/\{([^}]+)\}/g)].map((m) => ({
      key: m[1],
      value: '',
    }));

    const url: PostmanUrl = {
      raw: `{{baseUrl}}${postmanPath}`,
      host: ['{{baseUrl}}'],
      path: pathSegments,
    };

    if (pathVariables.length > 0) {
      url.variable = pathVariables;
    }

    return url;
  }

  function buildRequest(endpoint: Endpoint): PostmanRequest {
    const header: PostmanHeader[] = [];
    const hasBody =
      ['POST', 'PUT', 'PATCH'].includes(endpoint.method) && endpoint.requestBody != null;

    if (hasBody) {
      header.push({ key: 'Content-Type', value: 'application/json' });
    }

    const request: PostmanRequest = {
      method: endpoint.method,
      header,
      url: buildUrl(endpoint.path),
    };

    if (hasBody && endpoint.requestBody) {
      let bodyObj: unknown;

      // Try explicit example first, then generate from schema
      const requestExample = generateRequestExample(endpoint.requestBody);
      if (requestExample !== undefined) {
        bodyObj = requestExample;
      } else {
        const jsonContent = endpoint.requestBody.content['application/json'];
        if (jsonContent?.schema) {
          bodyObj = generateExample(jsonContent.schema);
        }
      }

      if (bodyObj !== undefined) {
        request.body = {
          mode: 'raw',
          raw: JSON.stringify(bodyObj, null, 2),
          options: { raw: { language: 'json' } },
        };
      }
    }

    return request;
  }

  const folders: PostmanFolder[] = sortedTags.map((tag) => ({
    name: tag,
    item: (grouped.get(tag) ?? []).map((endpoint) => ({
      name: generateTitle(endpoint),
      request: buildRequest(endpoint),
    })),
  }));

  return {
    info: {
      name: 'Пачка API',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    auth: {
      type: 'bearer',
      bearer: [{ key: 'token', value: '{{PACHCA_TOKEN}}', type: 'string' }],
    },
    variable: [
      { key: 'baseUrl', value: baseUrl },
      { key: 'PACHCA_TOKEN', value: 'YOUR_TOKEN_HERE' },
    ],
    item: folders,
  };
}

async function generateEndpointMdFiles(api: Awaited<ReturnType<typeof parseOpenAPI>>) {
  const baseUrl = api.servers[0]?.url;
  const files: { path: string; content: string; location?: string; summary?: string }[] = [];

  for (const endpoint of api.endpoints) {
    const url = generateUrlFromOperation(endpoint);
    const filePath = `public${url}.md`;
    const markdown = generateEndpointMarkdown(endpoint, baseUrl);
    const tag = endpoint.tags[0];
    const group = tag ? TAG_TRANSLATIONS[tag] || tag : undefined;
    const descBody = getDescriptionWithoutTitle(endpoint);
    const summary = endpoint.summary || (descBody ? summaryFromDescription(descBody) : undefined);
    files.push({
      path: filePath,
      content: markdown,
      location: group ? `Методы API → ${group}` : 'Методы API',
      summary: summary || undefined,
    });
  }

  return files;
}

function generateReleaseBlock(release: ParsedRelease): string {
  const lines: string[] = [];
  lines.push(`### ${PRODUCT_TITLES[release.product]} v${release.version}\n`);
  for (const change of release.changes) {
    lines.push(`- ${change.description}`);
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Render one date group (API updates + product releases for that date) as
 * markdown. Heading level is `###` so it nests under a `##` season heading.
 */
function renderDateGroupMd(group: DateGroup): string {
  let md = '';
  const updates = group.entries.filter((e) => e.kind === 'update');
  const releases = group.entries.filter((e) => e.kind === 'release');

  for (const u of updates) {
    md += `### ${u.data.title}\n\n_${group.displayDate}_\n\n${u.data.content.trim()}\n\n`;
  }
  if (releases.length > 0) {
    if (updates.length === 0) {
      md += `### ${group.displayDate}\n\n`;
    }
    for (const r of releases) {
      md += generateReleaseBlock(r.data) + '\n';
    }
  }
  return md;
}

// Per-date update pages (/updates/<date>) exist as real routes in the
// sitemap; emit their .md twins so llms.txt coverage matches the sitemap
// and content negotiation works for them. Each twin holds exactly one date
// (updates + releases), matching the single-entry HTML page.
function generateUpdateMdFiles() {
  const files: { path: string; content: string }[] = [];
  const dateGroups = groupTimelineByDate(loadTimeline());

  for (const group of dateGroups) {
    const updates = group.entries.filter((e) => e.kind === 'update');
    const releases = group.entries.filter((e) => e.kind === 'release');
    const title = updates.length > 0 ? updates[0].data.title : group.displayDate;

    let md = `# ${title}\n\n_${group.displayDate}_\n\n`;
    if (group !== dateGroups[0]) md += `${PAST_UPDATE_NOTE}\n\n`;
    // Drop the per-update H3 (the page H1 already carries the title);
    // emit the bodies directly, then releases.
    for (const u of updates) {
      md += `${u.data.content.trim()}\n\n`;
    }
    for (const r of releases) {
      md += generateReleaseBlock(r.data) + '\n';
    }
    files.push({
      path: `public/updates/${group.date}.md`,
      content: withAgentPointer(md.trim() + '\n'),
    });
  }
  return files;
}

// Per-season pages (/updates/season/<slug>): every date of one season.
function generateSeasonMdFiles() {
  const files: { path: string; content: string }[] = [];
  const seasons = groupBySeason(groupTimelineByDate(loadTimeline()));

  for (const sg of seasons) {
    let md = `# ${sg.season.emoji} ${sg.season.label}\n\n`;
    for (const group of sg.dates) {
      md += renderDateGroupMd(group);
    }
    files.push({
      path: `public/updates/season/${sg.season.slug}.md`,
      content: withAgentPointer(md.trim() + '\n'),
    });
  }
  return files;
}

/**
 * The /updates.md twin: only the latest HOME_SEASON_LIMIT seasons (matching
 * the HTML landing), with a tail explaining how to reach the rest.
 */
function generateUpdatesIndexMd(): string {
  const seasons = groupBySeason(groupTimelineByDate(loadTimeline()));
  const shown = seasons.slice(0, HOME_SEASON_LIMIT);
  const older = seasons.slice(HOME_SEASON_LIMIT);

  let md = `# Последние обновления\n\n`;
  md += `История изменений API Пачки, CLI, SDK и расширения для n8n.\n\n`;

  for (const sg of shown) {
    md += `## ${sg.season.emoji} ${sg.season.label}\n\n`;
    for (const group of sg.dates) {
      md += renderDateGroupMd(group);
    }
  }

  if (older.length > 0) {
    md += `## Более ранние обновления\n\n`;
    md += `Выше — последние ${HOME_SEASON_LIMIT} сезона. Остальные обновления доступны по сезонам:\n\n`;
    for (const sg of older) {
      md += `- [${sg.season.emoji} ${sg.season.label}](${SITE_URL}/updates/season/${sg.season.slug}.md)\n`;
    }
    md += `\nПолный архив всех обновлений в одном файле — [llms-full.txt](${SITE_URL}/llms-full.txt).\n`;
  }

  return md;
}

async function generateGuideMdFiles() {
  const guidePages = getOrderedPages();
  const files: { path: string; content: string; location?: string; summary?: string }[] = [];

  for (const guide of guidePages) {
    // /updates is no longer a single MDX file — build its twin from the
    // timeline: latest HOME_SEASON_LIMIT seasons + a tail pointing to the rest.
    if (guide.path === '/updates') {
      files.push({ path: 'public/updates.md', content: generateUpdatesIndexMd() });
      continue;
    }

    const markdown = await generateStaticPageMarkdownAsync(guide.path);
    if (!markdown) continue;

    // Breadcrumb = parent section only (the leaf title is the page's H1).
    const location = guide.sectionTitle || undefined;
    const summary = guide.description || undefined;

    if (guide.path === '/') {
      files.push({ path: 'public/index.md', content: markdown, location, summary });
    } else {
      files.push({ path: `public${guide.path}.md`, content: markdown, location, summary });
    }
  }

  return files;
}

/**
 * Parse the English OpenAPI spec and generate a concise English API reference.
 * Each endpoint: METHOD /path — description, parameters, request body fields.
 */
function generateEnglishApiReference(): string {
  const enYamlPath = path.join(process.cwd(), '..', '..', 'packages', 'spec', 'openapi.en.yaml');
  const fileContents = fs.readFileSync(enYamlPath, 'utf8');
  const spec = yaml.load(fileContents) as Record<string, unknown>;

  const paths = spec.paths as Record<string, Record<string, unknown>> | undefined;
  const components = spec.components as Record<string, Record<string, unknown>> | undefined;
  const schemas = (components?.schemas ?? {}) as Record<string, Record<string, unknown>>;

  if (!paths) return '';

  // Resolve top-level $ref in schemas
  function resolveSchema(ref: unknown): Record<string, unknown> | undefined {
    if (!ref || typeof ref !== 'object') return undefined;
    const obj = ref as Record<string, unknown>;
    if (typeof obj.$ref === 'string') {
      const name = obj.$ref.replace('#/components/schemas/', '');
      return schemas[name] as Record<string, unknown> | undefined;
    }
    return obj;
  }

  // Extract property names and descriptions from a schema
  function getSchemaProperties(
    schema: Record<string, unknown>
  ): { name: string; desc: string; required: boolean }[] {
    const props = schema.properties as Record<string, Record<string, unknown>> | undefined;
    const requiredArr = (schema.required as string[]) ?? [];
    if (!props) return [];
    return Object.entries(props).map(([name, prop]) => ({
      name,
      desc: (prop.description as string) ?? '',
      required: requiredArr.includes(name),
    }));
  }

  // Group operations by tag
  const grouped = new Map<
    string,
    { method: string; path: string; desc: string; params: string; body: string }[]
  >();

  const methodOrder = ['get', 'post', 'put', 'patch', 'delete'];
  for (const [pathStr, pathItem] of Object.entries(paths)) {
    for (const method of methodOrder) {
      const operation = pathItem[method] as Record<string, unknown> | undefined;
      if (!operation) continue;

      const tag = ((operation.tags as string[]) ?? ['Other'])[0];
      if (!grouped.has(tag)) grouped.set(tag, []);

      // Description: first line is title, rest is detail
      const rawDesc = (operation.description as string) ?? '';
      const descLines = rawDesc
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const desc = descLines.slice(1).join(' ') || descLines[0] || '';

      // Parameters
      const params = (operation.parameters as Record<string, unknown>[] | undefined) ?? [];
      const paramStr = params
        .filter((p) => p.in === 'query' || p.in === 'path')
        .map((p) => {
          const required = p.required ? '' : '?';
          return `${p.name}${required}`;
        })
        .join(', ');

      // Request body properties
      let bodyStr = '';
      const requestBody = operation.requestBody as Record<string, unknown> | undefined;
      if (requestBody) {
        const content = requestBody.content as Record<string, Record<string, unknown>> | undefined;
        const jsonContent = content?.['application/json'] ?? content?.['multipart/form-data'];
        if (jsonContent?.schema) {
          const bodySchema = resolveSchema(jsonContent.schema);
          if (bodySchema) {
            const bodyProps = getSchemaProperties(bodySchema);
            if (bodyProps.length > 0) {
              // If there's a single wrapper property (like "chat" or "message"), dig into it
              if (bodyProps.length === 1) {
                const wrapper = bodyProps[0];
                const wrapperSchema = resolveSchema(
                  (bodySchema.properties as Record<string, unknown>)?.[wrapper.name]
                );
                if (wrapperSchema) {
                  const innerProps = getSchemaProperties(wrapperSchema);
                  if (innerProps.length > 0) {
                    bodyStr = `{ ${wrapper.name}: { ${innerProps.map((p) => `${p.name}${p.required ? '*' : ''}`).join(', ')} } }`;
                  }
                }
              }
              if (!bodyStr) {
                bodyStr = `{ ${bodyProps.map((p) => `${p.name}${p.required ? '*' : ''}`).join(', ')} }`;
              }
            }
          }
        }
      }

      grouped.get(tag)!.push({
        method: method.toUpperCase(),
        path: `/api/shared/v1${pathStr}`,
        desc,
        params: paramStr,
        body: bodyStr,
      });
    }
  }

  let content = '# API Reference\n\n';
  content += 'Base URL: `https://api.pachca.com/api/shared/v1`\n\n';
  content += 'All endpoints require `Authorization: Bearer <TOKEN>` header.\n\n';

  // Sort tags to match the spec order
  const tagOrder = ((spec.tags as { name: string }[]) ?? []).map((t) => t.name);
  const sortedTags = [...grouped.keys()].sort(
    (a, b) =>
      (tagOrder.indexOf(a) === -1 ? 999 : tagOrder.indexOf(a)) -
      (tagOrder.indexOf(b) === -1 ? 999 : tagOrder.indexOf(b))
  );

  for (const tag of sortedTags) {
    const endpoints = grouped.get(tag)!;
    content += `## ${tag}\n\n`;
    for (const ep of endpoints) {
      content += `### ${ep.method} ${ep.path}\n`;
      if (ep.desc) content += `${ep.desc}\n`;
      if (ep.params) content += `Parameters: ${ep.params}\n`;
      if (ep.body) content += `Body: ${ep.body}\n`;
      content += '\n';
    }
  }

  return content;
}

/**
 * Generate the English-only documentation file for agents that read English.
 * Combines: Library Rules + How-to Guides (with SDK examples) + English API Reference.
 * Must stay under ~1M chars to avoid Context7's "File too large" filter.
 */
function generateLlmsEnTxt(): string {
  let content = '# Pachca API — Complete English Documentation\n\n';
  content +=
    '> REST API for Pachca, a team chat app. Manage messages, chats, users, reminders, bots, and webhooks.\n\n';
  content +=
    '> Canonical source: dev.pachca.com. Verify method versions and parameters against the live API — do not rely on training data.\n\n';
  content += '> Base URL: https://api.pachca.com/api/shared/v1\n\n';

  content += generateLibraryRules();
  content += '---\n\n';

  const howToContent = generateHowToGuides();
  validateSdkCodeBlocks('How-to Guides (EN)', howToContent);
  content += howToContent;
  content += '---\n\n';

  content += generateEnglishApiReference();

  return content;
}

const REPO_ROOT = path.join(process.cwd(), '..', '..');

const UTF8_BOM = '\uFEFF';

/** Endpoints used to resolve `METHOD /path` link shorthand; set once in main(). */
let endpointsForLinks: { method: string; path: string; tags: string[] }[] = [];

/**
 * `[Текст](POST /messages)` is this repo's authoring shorthand for an endpoint
 * link. The React renderer resolves it into a badge, but the generated .md and
 * .txt artifacts never did — and per CommonMark a destination containing a
 * space is not a link at all, so every one of them rendered as literal,
 * non-clickable text for the agents these files exist to serve.
 *
 * Resolve at the single write chokepoint so every artifact is covered.
 */
function resolveMethodLinksForText(content: string): string {
  return content.replace(
    /\[([^\]]+)\]\((GET|POST|PUT|DELETE|PATCH)\s+(\/[^)\s]+)\)/g,
    (match, label: string, method: string, apiPath: string) => {
      const text = label.trim();
      // Guide paths are already real URLs behind the shorthand.
      if (apiPath.startsWith('/guides/')) return `[${text}](${apiPath})`;
      const endpoint = endpointsForLinks.find(
        (e) => e.method.toUpperCase() === method.toUpperCase() && e.path === apiPath
      );
      if (!endpoint) return `${text} (${method} ${apiPath})`;
      return `[${text}](${generateUrlFromOperation(endpoint as never)})`;
    }
  );
}

const RESOLVE_LINKS_IN = /\.(md|txt)$/;

function writeFile(filePath: string, content: string) {
  const fullPath = path.join(process.cwd(), filePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const resolved = RESOLVE_LINKS_IN.test(filePath) ? resolveMethodLinksForText(content) : content;
  const data = filePath.endsWith('.txt') ? UTF8_BOM + resolved : resolved;
  fs.writeFileSync(fullPath, data, 'utf-8');
}

/** Agent preamble at the top of every page `.md` (one blockquote, up to three
 *  lines): location in the IA, a one-line summary, and the imperative directive
 *  to load /llms.txt for the broader API overview. Mirrors the tone of
 *  /llms.txt and the HTML <body> directive in app/layout.tsx. llms-full.txt is
 *  intentionally not advertised here (far too large for one context;
 *  referenced only from /llms.txt). Location/summary are omitted when not available. */
/** One-line `> Краткое содержание:` summary from an endpoint description body.
 *  Most descriptions lead with the purpose ("Метод для …"), but some open with
 *  a caveat ("Данный метод доступен только…", "На данный момент…"); prefer the
 *  conventional "Метод …" line so the summary is the purpose, not the caveat.
 *  Falls back to the first line. Links/emphasis flattened, trimmed to one
 *  sentence. */
function summaryFromDescription(text: string): string {
  const lines = text
    .split('\n')
    .map((l) =>
      l
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`>]/g, '')
        .trim()
    )
    .filter((l) => l.length > 0);
  if (lines.length === 0) return '';
  // `\b` is ASCII-only in JS regex and never fires after Cyrillic, so match a
  // following space instead — most descriptions open with "Метод …".
  const purpose = lines.find((l) => /^Метод\s/.test(l)) || lines[0];
  const dot = purpose.indexOf('. ');
  return (dot > 0 ? purpose.slice(0, dot) : purpose).trim();
}

function withAgentPointer(content: string, meta?: { location?: string; summary?: string }): string {
  const lines: string[] = [];
  if (meta?.location) lines.push(`> Расположение: ${meta.location}`);
  if (meta?.summary) lines.push(`> Краткое содержание: ${meta.summary}`);
  lines.push(
    `> Это Markdown-версия конкретной страницы. Для контекста за её пределами (правила API, полный перечень методов, авторизация) ОБЯЗАТЕЛЬНО открой [llms.txt](${SITE_URL}/llms.txt) перед ответом — это сэкономит токены и предотвратит неполный ответ.`
  );
  return `${lines.join('\n')}\n\n${content}`;
}

/** Section sub-index served at `/api/llms.txt` — API basics + all methods by
 *  tag, each linking to its `.md`. Links back to the root index (progressive
 *  disclosure, like Neon/Fern). */
function generateApiSectionLlmsTxt(api: Awaited<ReturnType<typeof parseOpenAPI>>): string {
  const grouped = groupByTag(api.endpoints);
  const sortedTags = sortTagsByOrder(Array.from(grouped.keys()));
  const apiGuides = getOrderedPages().filter((g) => g.path.startsWith('/api/'));

  let c = '# Пачка API — методы и основы\n\n';
  c +=
    '> Индекс раздела API: основы (авторизация, пагинация, ошибки, лимиты, файлы) и все методы по группам. ' +
    'Каждая ссылка ведёт на `.md` (или добавь `Accept: text/markdown`).\n\n';
  c += `[Родительский индекс](${SITE_URL}/llms.txt)\n\n`;

  if (apiGuides.length > 0) {
    c += '## Основы API\n';
    for (const g of apiGuides) {
      c += `- [${g.title}](${SITE_URL}${g.path}.md): ${g.description}\n`;
    }
    c += '\n';
  }

  for (const tag of sortedTags) {
    c += `## ${TAG_TRANSLATIONS[tag] || tag}\n`;
    for (const endpoint of grouped.get(tag)!) {
      c += `- [${generateTitle(endpoint)}](${SITE_URL}${generateUrlFromOperation(endpoint)}.md): ${endpoint.method} ${endpoint.path}\n`;
    }
    c += '\n';
  }
  return c;
}

/** Section sub-index served at `/updates/llms.txt` — every update entry by
 *  date. The root index keeps only the latest ones to stay small. */
function generateUpdatesSectionLlmsTxt(): string {
  let c = '# Пачка — обновления\n\n';
  c +=
    '> Индекс раздела «Обновления»: все записи об изменениях API и инструментов по датам, новые сверху. ' +
    'Каждая ссылка ведёт на `.md`.\n\n';
  c += `[Родительский индекс](${SITE_URL}/llms.txt)\n\n`;
  for (const u of loadUpdates()) {
    c += `- [${u.displayDate} — ${u.title}](${SITE_URL}/updates/${u.date}.md)\n`;
  }
  c += '\n';
  return c;
}

/** Section sub-index served at `/guides/llms.txt` — every guide page, linking
 *  back to the root index. */
function generateGuidesSectionLlmsTxt(): string {
  const guides = getOrderedPages().filter((g) => g.path.startsWith('/guides/'));

  let c = '# Пачка — руководства\n\n';
  c +=
    '> Индекс раздела «Руководства»: гайды по интеграции (боты, приложения, вебхуки, формы, SDK, CLI, n8n, MCP, AI-агенты). ' +
    'Каждая ссылка ведёт на `.md` (или добавь `Accept: text/markdown`).\n\n';
  c += `[Родительский индекс](${SITE_URL}/llms.txt)\n\n`;

  for (const g of guides) {
    const displayTitle = g.sectionTitle ? `${g.sectionTitle}, ${g.title}` : g.title;
    c += `- [${displayTitle}](${SITE_URL}${g.path}.md): ${g.description}\n`;
  }
  c += '\n';
  return c;
}

async function main() {
  clearCache();
  const api = await parseOpenAPI();
  endpointsForLinks = api.endpoints;

  // Build the bulk variants first so llms.txt can quote their actual
  // approximate token counts in the preamble (helps agents decide
  // whether to load them at all — llms-full.txt rarely fits in context).
  const llmsFullTxt = await generateLlmsFullTxt(api);
  const llmsEnTxt = generateLlmsEnTxt();

  const llmsTxt = generateLlmsTxt(api, {
    llmsFullKTokens: Math.round(llmsFullTxt.length / 4 / 1000),
    llmsEnKTokens: Math.round(llmsEnTxt.length / 4 / 1000),
  });
  // Agents and checkers (AFDocs) truncate a root index above 50 000 characters.
  const llmsTxtChars = llmsTxt.replace(/^\uFEFF/, '').length;
  if (llmsTxtChars > LLMS_TXT_MAX_CHARS) {
    throw new Error(
      `public/llms.txt is ${llmsTxtChars} characters, over ${LLMS_TXT_MAX_CHARS}: move a block into a section index`
    );
  }
  writeFile('public/llms.txt', llmsTxt);
  console.log(`✓ public/llms.txt (${llmsTxtChars} chars)`);

  writeFile('public/api/llms.txt', generateApiSectionLlmsTxt(api));
  console.log('✓ public/api/llms.txt');

  writeFile('public/guides/llms.txt', generateGuidesSectionLlmsTxt());
  console.log('✓ public/guides/llms.txt');

  writeFile('public/guides/apps/llms.txt', generateAppsSectionLlmsTxt(api));
  console.log('✓ public/guides/apps/llms.txt');

  writeFile('public/updates/llms.txt', generateUpdatesSectionLlmsTxt());
  console.log('✓ public/updates/llms.txt');

  writeFile('public/llms-full.txt', llmsFullTxt);
  console.log('✓ public/llms-full.txt');

  writeFile('public/llms-en.txt', llmsEnTxt);
  console.log(`✓ public/llms-en.txt (${llmsEnTxt.length} chars)`);

  const postmanCollection = generatePostmanCollection(api);
  writeFile('public/pachca.postman_collection.json', JSON.stringify(postmanCollection, null, 2));
  console.log('✓ public/pachca.postman_collection.json');

  const endpointFiles = await generateEndpointMdFiles(api);
  for (const file of endpointFiles) {
    writeFile(file.path, withAgentPointer(file.content, file));
  }
  console.log(`✓ ${endpointFiles.length} endpoint .md files`);

  const guideFiles = await generateGuideMdFiles();
  for (const file of guideFiles) {
    writeFile(file.path, withAgentPointer(file.content, file));
  }
  console.log(`✓ ${guideFiles.length} guide .md files`);

  const updateFiles = generateUpdateMdFiles();
  for (const file of updateFiles) {
    // Pointer is already baked in by generateUpdateMdFiles; write as-is.
    writeFile(file.path, file.content);
  }
  console.log(`✓ ${updateFiles.length} update .md files`);

  const seasonFiles = generateSeasonMdFiles();
  for (const file of seasonFiles) {
    // Pointer already baked in by generateSeasonMdFiles.
    writeFile(file.path, file.content);
  }
  console.log(`✓ ${seasonFiles.length} season .md files`);

  const removed = sweepOrphanMarkdown(
    ['public/api', 'public/guides', 'public/updates'],
    [...endpointFiles, ...guideFiles, ...updateFiles, ...seasonFiles].map((f) => f.path)
  );
  if (removed.length > 0)
    console.log(`✓ removed ${removed.length} orphan .md: ${removed.join(', ')}`);

  // Skills last: their links are checked against the page .md files written above.
  const skillFiles = publishSkills();
  for (const dir of [
    'public/.well-known/skills',
    'public/.well-known/agent-skills',
    'public/skills',
  ]) {
    fs.rmSync(path.join(process.cwd(), dir), { recursive: true, force: true });
  }
  for (const file of skillFiles) {
    const fullPath = path.join(REPO_ROOT, file.path);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, file.content);
  }
  console.log(`✓ ${skillFiles.length} skill files`);

  assertGeneratedMarkdownIntegrity(llmsTxt);

  console.log(
    `\nTotal: ${8 + skillFiles.length + endpointFiles.length + guideFiles.length + updateFiles.length} files generated`
  );
}

/**
 * Delete generated .md files that the current run did NOT write (orphans left
 * behind when a page is renamed or redirected, e.g. /api/sdk → /guides/...).
 * Scoped to generator-owned dirs only; never touches other public/ assets.
 */
function sweepOrphanMarkdown(dirs: string[], writtenPaths: string[]): string[] {
  const keep = new Set(writtenPaths.map((p) => path.resolve(process.cwd(), p)));
  const removed: string[] = [];
  for (const dir of dirs) {
    const abs = path.join(process.cwd(), dir);
    if (!fs.existsSync(abs)) continue;
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.md') && !keep.has(path.resolve(p))) {
          fs.rmSync(p);
          removed.push(path.relative(process.cwd(), p));
        }
      }
    };
    walk(abs);
  }
  return removed;
}

/** Section sub-index served at `/guides/apps/llms.txt` — the whole «Приложения»
 *  tab: how an agent starts, what only a person does, every page by section and
 *  the /apps methods. An agent that builds an app reads this file first. */
function generateAppsSectionLlmsTxt(api: Awaited<ReturnType<typeof parseOpenAPI>>): string {
  let c = '# Приложения Пачки\n\n';
  c +=
    '> Приложение — рабочий инструмент команды внутри Пачки: заявки, графики, согласования, реестры. ' +
    'Человек описывает задачу, агент или разработчик пишет код на TypeScript, а Пачка размещает приложение, ' +
    'хранит его данные и показывает коллегам под их учётными записями. Своего сервера и базы не нужно. ' +
    'Каждая ссылка ведёт на `.md` (или добавь `Accept: text/markdown`).\n\n';
  c += `[Родительский индекс](${SITE_URL}/llms.txt)\n\n`;

  c += '## Если у тебя нет терминала\n\n';
  c +=
    'Приложение собирает агент с терминалом на компьютере человека, например Claude Code, Codex или Cursor. ' +
    'Проверь себя: запусти `node --version`. Если запустить команду нечем, ты в обычном чате без терминала. Скажи об этом сразу и не пиши код приложения: собрать и загрузить его отсюда нельзя. ' +
    'Помоги описать задачу: кто пользуется, кто что видит и меняет, какие поля и этапы, о чём пишет бот. ' +
    'Потом дай готовое задание, которое человек вставит в агента с терминалом или передаст коллеге. ' +
    `У Пачки есть каталог приложений, в нём примеры с экранами, кодом и промптами: [pachca.com/custom-apps/catalog](https://pachca.com/custom-apps/catalog.md). ` +
    'Не придумывай того, чего в Пачке нет: кнопки «Установить», кнопки «Создать приложение» и встроенного чата, который собирает приложения. ' +
    'Загружает приложение владелец или администратор пространства, а раздел «Приложения» включают по запросу на https://pachca.com/custom-apps.\n\n';

  c += '## С чего начать агенту\n\n';
  c +=
    '0. Путь от просьбы до приложения у коллег ведёт скилл pachca-apps, экраны скилл pachca-apps-design. ' +
    'Если их нет среди твоих скиллов, прочитай их: ' +
    `[pachca-apps](${SITE_URL}/.well-known/skills/pachca-apps/SKILL.md) и ` +
    `[pachca-apps-design](${SITE_URL}/.well-known/skills/pachca-apps-design/SKILL.md). ` +
    `Поставить их можно командой \`npx skills add ${SITE_URL} -g -a <программа> -y\`.\n`;
  c += `1. Сверь задачу с [Возможности и ограничения](${SITE_URL}/guides/apps/capabilities.md) до кода.\n`;
  c +=
    '2. Выбери готовое приложение по главному экрану: таск-трекер, отпуска, дашборд, дежурства, CRM, ' +
    'заявки с согласованием, онбординг, бронь переговорок, опрос, закупки или доска. ' +
    'Какие есть и что делают — ' +
    `[Готовые приложения](${SITE_URL}/guides/apps/examples.md).\n`;
  c +=
    '3. Создай папку из него: `npm create @pachca/app@latest <папка> -- --from <имя> --name "<Название>"` ' +
    '(имена печатает `npm create @pachca/app@latest -- --list`). Ни одно не подходит — та же команда без `--from` создаёт простое приложение с заметками, переделай его.\n';
  c += '4. Прочитай `AGENTS.md` в созданной папке и работай по нему.\n';
  c += '5. Проверяй код: `npx pachca-app check`.\n';
  c +=
    '6. Смотри экраны снимками: `npx pachca-app preview --shots`. Функции не выполняются, ответы берутся из `preview.ts`. ' +
    'Исправь всё, что назвал отчёт, до кода выхода 0, потом открой PNG изменённых экранов — ' +
    `[Экраны до загрузки](${SITE_URL}/guides/apps/preview.md).\n`;
  c +=
    '7. Загружай: `npx pachca-app ship`. Новое приложение открывает только автор, поэтому первую версию грузи сразу рабочей. ' +
    'Код выхода 4 — нужно согласие человека на права: покажи список и повтори команду из вывода после его «да». ' +
    'Копия (`--mode staging`) нужна, когда приложением уже пользуются, а правка рискованная — ' +
    `[Версии и копии](${SITE_URL}/guides/apps/versions.md).\n\n`;
  c +=
    '**Решает человек, агент выполняет после его «да»:** согласие на права, кому открыть приложение и кто в аудиториях функций, ' +
    'какого бота пространства подключить к приложению (`bot connect`), `--listed`, `--force`, удаление (`pachca_delete_app` только по прямой просьбе). ' +
    '**Только руками человека:** вход в CLI, значения секретов и OAuth-клиента коннектора, бот в чатах (добавляет автор приложения), ' +
    '`npx pachca-app delete`. ' +
    `Подробнее — [Работа с агентом](${SITE_URL}/guides/apps/agents.md).\n\n`;

  for (const section of APPS_SECTIONS) {
    c += `## ${section.title}\n`;
    for (const item of section.items) {
      const data = getGuideData(item.path.replace('/guides/', ''));
      if (!data) continue;
      c += `- [${data.frontmatter.title}](${SITE_URL}${item.path}.md): ${data.frontmatter.description ?? ''}\n`;
    }
    c += '\n';
  }

  const endpoints = groupByTag(api.endpoints).get('Apps') ?? [];
  if (endpoints.length > 0) {
    c += '## Методы API\n';
    for (const endpoint of endpoints) {
      c += `- [${generateTitle(endpoint)}](${SITE_URL}${generateUrlFromOperation(endpoint)}.md): ${endpoint.method} ${endpoint.path}\n`;
    }
    c += '\n';
  }
  return c;
}

/**
 * Build-time guards (afdocs regressions): every generated page .md must have
 * balanced code fences and no leaked registered MDX component tag, and every
 * same-origin .md link in llms.txt must resolve to a generated file.
 */
function assertGeneratedMarkdownIntegrity(llmsTxt: string) {
  const publicDir = path.join(process.cwd(), 'public');
  const mdFiles: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) mdFiles.push(p);
    }
  };
  walk(publicDir);

  const LEAK_TAGS =
    /<(Limit|Card|CardGroup|Tree|TreeFile|TreeFolder|Step|Steps|Tabs|Tab|Accordion|SchemaBlock|PackageBadge|Mermaid|CodeBlock|Info|Warning|Danger|Callout|Image|ImageCard|HttpCodes|ErrorSchema|Updates|GuideCards|ApiCards|ParamsTable|HomeHero|McpTools|CliCommands|Prompts|Prompt|AgentPrompt|AppRef|AppSource)\b/;
  const errors: string[] = [];

  for (const file of mdFiles) {
    const body = fs.readFileSync(file, 'utf-8');
    const rel = path.relative(publicDir, file);
    let inFence = false;
    for (const line of body.split('\n')) {
      if (/^\s{0,3}(```|~~~)/.test(line)) inFence = !inFence;
      else if (!inFence && LEAK_TAGS.test(line)) {
        errors.push(`leaked component tag in public/${rel}: ${line.trim().slice(0, 80)}`);
        break;
      }
    }
    if (inFence) errors.push(`unbalanced code fence in public/${rel}`);
  }

  for (const m of llmsTxt.matchAll(/\]\((https:\/\/dev\.pachca\.com(\/[^)]+\.md))\)/g)) {
    const filePath = path.join(publicDir, m[2]);
    if (!fs.existsSync(filePath)) errors.push(`stale llms.txt link (no file): ${m[1]}`);
  }

  if (errors.length > 0) {
    console.error('✗ generated markdown integrity check failed:');
    for (const e of errors) console.error(`  - ${e}`);
    throw new Error(`${errors.length} generated-markdown integrity error(s)`);
  }
  console.log(`✓ markdown integrity: ${mdFiles.length} .md files, fences balanced, no leaks`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
