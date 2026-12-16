type Redirect = {
  source: string;
  destination: string;
  permanent?: boolean;
};

const redirects: Redirect[] = [
  // Компоненты описаны одной страницей: таблица всех компонентов, свойства лежат в .d.ts пакета,
  // целые части экрана на странице «Блоки экрана».
  ...['components-forms', 'components-data', 'components-charts'].flatMap((page) => [
    { source: `/guides/apps/${page}`, destination: '/guides/apps/components', permanent: true },
    {
      source: `/guides/apps/${page}.md`,
      destination: '/guides/apps/components.md',
      permanent: true,
    },
  ]),

  // Манифеста приложения больше нет: права объявляет каждая функция, хосты браузера
  // в browser.ts. Страница «Манифест» стала «Объявлениями функций».
  { source: '/guides/apps/manifest', destination: '/guides/apps/declarations', permanent: true },
  {
    source: '/guides/apps/manifest.md',
    destination: '/guides/apps/declarations.md',
    permanent: true,
  },

  // Разбор приложения «Заявки и согласование» по частям убран: что оно умеет, сказано
  // в «Примерах и приёмах», бот, форма и сводка по расписанию на своих страницах.
  {
    source: '/guides/apps/approvals',
    destination: '/guides/apps/examples#zayavki-i-soglasovanie',
    permanent: true,
  },
  {
    source: '/guides/apps/approvals.md',
    destination: '/guides/apps/examples.md',
    permanent: true,
  },

  // Гайд по Albato уехал в help-центр. Сам `/guides/albato` редиректит proxy.ts,
  // но `.md`-двойник туда не доходит: matcher исключает всё, что кончается на
  // `.md`. А llms.txt и skill.md обещают агентам, что `.md` можно дописать
  // к любому адресу — поэтому вариант с расширением нужен здесь.
  {
    source: '/guides/albato.md',
    destination: 'https://pachca.com/help-center/integrations/albato',
    permanent: true,
  },

  // «Первый бот» объединён с «Созданием бота»: путь до первого ответа теперь там,
  // а код бота, который отвечает в треде, — в разделе «Пример бота» на «Общении с ботом».
  { source: '/guides/bots/first-bot', destination: '/guides/bots/setup', permanent: true },
  { source: '/guides/bots/first-bot.md', destination: '/guides/bots/setup.md', permanent: true },

  // Страницы сценариев убраны: знание о том, как делать задачи в Пачке, теперь
  // в скиллах для агентов, а `pachca guide` из CLI удалён.
  { source: '/guides/workflows', destination: '/guides/ai-agents/overview', permanent: true },
  { source: '/guides/workflows.md', destination: '/guides/ai-agents/overview.md', permanent: true },
  { source: '/guides/cli/workflows', destination: '/guides/cli/overview', permanent: true },
  { source: '/guides/cli/workflows.md', destination: '/guides/cli/overview.md', permanent: true },

  // Команд в плагине больше нет: пересказ и разбор треда взял скилл pachca-search,
  // слежение за тредом стало скиллом pachca-watch-thread. Оба описаны на странице
  // скиллов.
  { source: '/guides/mcp/commands', destination: '/guides/ai-agents/skills', permanent: true },
  {
    source: '/guides/mcp/commands.md',
    destination: '/guides/ai-agents/skills.md',
    permanent: true,
  },

  // Скиллы и плагин переехали из раздела MCP в «AI-агенты»: скиллы работают
  // с MCP, CLI, API и SDK, а плагин ставит в программу агента и сервер, и скиллы.
  { source: '/guides/mcp/skills', destination: '/guides/ai-agents/skills', permanent: true },
  { source: '/guides/mcp/skills.md', destination: '/guides/ai-agents/skills.md', permanent: true },
  { source: '/guides/mcp/plugin', destination: '/guides/ai-agents/plugin', permanent: true },
  { source: '/guides/mcp/plugin.md', destination: '/guides/ai-agents/plugin.md', permanent: true },

  // Семь прежних скиллов убраны 28.10.2026, их роль взяли новые. Старые адреса
  // ведут на скилл-вход: в нём таблица, какой скилл за что отвечает.
  {
    source:
      '/.well-known/skills/:name(pachca-chats|pachca-forms|pachca-messages|pachca-profile|pachca-security|pachca-tasks|pachca-users)/:path*',
    destination: '/skill.md',
    permanent: true,
  },

  // Короткий адрес раздела MCP: его можно назвать вслух и напечатать.
  { source: '/mcp', destination: '/guides/mcp/overview', permanent: false },
  { source: '/mcp.md', destination: '/guides/mcp/overview.md', permanent: false },

  // Файлы discovery, у которых один дом на другом адресе. Агенты и сканеры
  // ищут их у сайта документации, поэтому отсюда ведём туда, где они живут:
  // метаданные OAuth — у сервера авторизации api.pachca.com (issuer), общий
  // каталог ИИ-интерфейсов с API и MCP — на pachca.com. Так же поступает pachca.com.
  {
    source: '/.well-known/oauth-authorization-server',
    destination: 'https://api.pachca.com/.well-known/oauth-authorization-server',
    permanent: true,
  },
  {
    source: '/.well-known/ai-catalog.json',
    destination: 'https://pachca.com/.well-known/ai-catalog.json',
    permanent: true,
  },

  // ===== Корни разделов → стартовые страницы (иначе 404) =====
  { source: '/api', destination: '/api/authorization', permanent: false },
  { source: '/guides', destination: '/guides/quickstart', permanent: false },

  // ===== IA-переносы методов (роспуск Common, token-info → OAuth, unfurl → Messages) =====
  { source: '/api/profile/get-info', destination: '/api/oauth/token-info', permanent: true },
  { source: '/api/profile/get-info.md', destination: '/api/oauth/token-info.md', permanent: true },
  {
    source: '/api/common/request-export',
    destination: '/api/chats/request-export',
    permanent: true,
  },
  {
    source: '/api/common/request-export.md',
    destination: '/api/chats/request-export.md',
    permanent: true,
  },
  { source: '/api/common/get-exports', destination: '/api/chats/download-export', permanent: true },
  {
    source: '/api/common/get-exports.md',
    destination: '/api/chats/download-export.md',
    permanent: true,
  },
  { source: '/api/common/uploads', destination: '/api/files/uploads', permanent: true },
  { source: '/api/common/uploads.md', destination: '/api/files/uploads.md', permanent: true },
  { source: '/api/common/direct-url', destination: '/api/files/direct-url', permanent: true },
  { source: '/api/common/direct-url.md', destination: '/api/files/direct-url.md', permanent: true },
  {
    source: '/api/common/custom-properties',
    destination: '/api/custom-properties/list',
    permanent: true,
  },
  {
    source: '/api/common/custom-properties.md',
    destination: '/api/custom-properties/list.md',
    permanent: true,
  },
  { source: '/api/link-previews/add', destination: '/api/messages/unfurl', permanent: true },
  { source: '/api/link-previews/add.md', destination: '/api/messages/unfurl.md', permanent: true },

  // ===== Guides → Standalone (temporary to avoid browser 308 cache issues) =====
  { source: '/guides/updates', destination: '/updates', permanent: false },
  { source: '/guides/updates.md', destination: '/updates.md', permanent: false },
  { source: '/guides/updates/:date', destination: '/updates/:date', permanent: false },

  // ===== Guides: accordion parent → first child =====
  { source: '/guides/forms', destination: '/guides/forms/overview' },
  { source: '/guides/forms.md', destination: '/guides/forms/overview.md' },
  { source: '/guides/n8n', destination: '/guides/n8n/overview' },
  { source: '/guides/n8n.md', destination: '/guides/n8n/overview.md' },
  { source: '/guides/apps', destination: '/guides/apps/overview', permanent: false },
  { source: '/guides/apps.md', destination: '/guides/apps/overview.md', permanent: false },
  { source: '/guides/cli', destination: '/guides/cli/overview' },
  { source: '/guides/cli.md', destination: '/guides/cli/overview.md' },
  { source: '/guides/ai-agents', destination: '/guides/ai-agents/overview' },
  { source: '/guides/ai-agents.md', destination: '/guides/ai-agents/overview.md' },
  { source: '/guides/mcp', destination: '/guides/mcp/overview', permanent: false },
  { source: '/guides/mcp.md', destination: '/guides/mcp/overview.md', permanent: false },
  { source: '/guides/bots', destination: '/guides/bots/overview' },
  { source: '/guides/bots.md', destination: '/guides/bots/overview.md' },
  { source: '/guides/webhook', destination: '/guides/webhook/overview' },
  { source: '/guides/webhook.md', destination: '/guides/webhook/overview.md' },

  // ===== SDK → Guides =====
  { source: '/api/sdk', destination: '/guides/sdk/overview' },
  { source: '/api/sdk.md', destination: '/guides/sdk/overview.md' },

  // ===== API → Guides (переезд из /api/ в /guides/) =====
  { source: '/api/quickstart', destination: '/guides/quickstart' },
  { source: '/api/quickstart.md', destination: '/guides/quickstart.md' },

  // ===== Guides → API Reference (переезд из /guides/ в /api/) =====
  { source: '/guides/authorization', destination: '/api/authorization' },
  { source: '/guides/authorization.md', destination: '/api/authorization.md' },
  { source: '/guides/requests-responses', destination: '/api/requests-responses' },
  { source: '/guides/requests-responses.md', destination: '/api/requests-responses.md' },
  { source: '/guides/errors', destination: '/api/errors' },
  { source: '/guides/errors.md', destination: '/api/errors.md' },

  // ===== mapper.ts cleanup (2026-03): action verbs + redundant suffix stripping =====
  // IMPORTANT: specific redirects MUST come before wildcard redirects below,
  // because Next.js evaluates redirects in order and first match wins.
  { source: '/chats/update-archive', destination: '/api/chats/archive' },
  { source: '/chats/update-archive.md', destination: '/api/chats/archive.md' },
  { source: '/chats/update-unarchive', destination: '/api/chats/unarchive' },
  { source: '/chats/update-unarchive.md', destination: '/api/chats/unarchive.md' },
  { source: '/members/remove-leave', destination: '/api/members/leave' },
  { source: '/members/remove-leave.md', destination: '/api/members/leave.md' },
  { source: '/members/list-members', destination: '/api/members/list' },
  { source: '/members/list-members.md', destination: '/api/members/list.md' },
  { source: '/members/add-members', destination: '/api/members/add' },
  { source: '/members/add-members.md', destination: '/api/members/add.md' },
  { source: '/members/update-members', destination: '/api/members/update' },
  { source: '/members/update-members.md', destination: '/api/members/update.md' },
  { source: '/members/remove-member', destination: '/api/members/remove' },
  { source: '/members/remove-member.md', destination: '/api/members/remove.md' },
  { source: '/reactions/list-reactions', destination: '/api/reactions/list' },
  { source: '/reactions/list-reactions.md', destination: '/api/reactions/list.md' },
  { source: '/reactions/add-reactions', destination: '/api/reactions/add' },
  { source: '/reactions/add-reactions.md', destination: '/api/reactions/add.md' },
  { source: '/reactions/remove-reactions', destination: '/api/reactions/remove' },
  { source: '/reactions/remove-reactions.md', destination: '/api/reactions/remove.md' },
  { source: '/thread/add-thread', destination: '/api/threads/add' },
  { source: '/thread/add-thread.md', destination: '/api/threads/add.md' },
  { source: '/link-previews/add-link-previews', destination: '/api/link-previews/add' },
  { source: '/link-previews/add-link-previews.md', destination: '/api/link-previews/add.md' },
  { source: '/views/create-open', destination: '/api/views/open' },
  { source: '/views/create-open.md', destination: '/api/views/open.md' },
  { source: '/profile/profile', destination: '/api/profile/get' },
  { source: '/profile/profile.md', destination: '/api/profile/get.md' },
  { source: '/read-member/list-read-member-ids', destination: '/api/read-member/list-readers' },
  {
    source: '/read-member/list-read-member-ids.md',
    destination: '/api/read-member/list-readers.md',
  },
  { source: '/common/list', destination: '/api/common/custom-properties' },
  { source: '/common/list.md', destination: '/api/common/custom-properties.md' },
  { source: '/common/create', destination: '/api/common/uploads' },
  { source: '/common/create.md', destination: '/api/common/uploads.md' },
  { source: '/profile/list-status', destination: '/api/profile/get-status' },
  { source: '/profile/list-status.md', destination: '/api/profile/get-status.md' },
  { source: '/users/list-status', destination: '/api/users/get-status' },
  { source: '/users/list-status.md', destination: '/api/users/get-status.md' },

  // ===== API methods: move under /api/ prefix =====
  // Wildcard redirects — catch-all for paths not matched by specific redirects above.
  { source: '/common/:path*', destination: '/api/common/:path*' },
  { source: '/profile/:path*', destination: '/api/profile/:path*' },
  { source: '/users/:path*', destination: '/api/users/:path*' },
  { source: '/group-tags/:path*', destination: '/api/group-tags/:path*' },
  { source: '/chats/:path*', destination: '/api/chats/:path*' },
  { source: '/members/:path*', destination: '/api/members/:path*' },
  { source: '/threads/:path*', destination: '/api/threads/:path*' },
  { source: '/messages/:path*', destination: '/api/messages/:path*' },
  { source: '/read-member/:path*', destination: '/api/read-member/:path*' },
  { source: '/reactions/:path*', destination: '/api/reactions/:path*' },
  { source: '/link-previews/:path*', destination: '/api/link-previews/:path*' },
  { source: '/tasks/:path*', destination: '/api/tasks/:path*' },
  { source: '/views/:path*', destination: '/api/views/:path*' },
  { source: '/bots/update', destination: '/api/bots/update' },
  { source: '/bots/update.md', destination: '/api/bots/update.md' },
  { source: '/bots/list-events', destination: '/api/bots/list-events' },
  { source: '/bots/list-events.md', destination: '/api/bots/list-events.md' },
  { source: '/bots/remove-event', destination: '/api/bots/remove-event' },
  { source: '/bots/remove-event.md', destination: '/api/bots/remove-event.md' },
  { source: '/bots/webhooks', destination: '/guides/webhook' },
  { source: '/bots/webhooks.md', destination: '/guides/webhook.md' },
  { source: '/security/list', destination: '/api/security/list' },
  { source: '/security/list.md', destination: '/api/security/list.md' },
  { source: '/search/:path*', destination: '/api/search/:path*' },
];

export default redirects;
