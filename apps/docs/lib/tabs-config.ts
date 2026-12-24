/**
 * Tab-based navigation configuration for the developer portal.
 * Seven top-level tabs rendered under the logo in the header.
 */

export type TabId = 'guides' | 'api' | 'apps' | 'cli' | 'sdk' | 'n8n' | 'updates';

export interface TabConfig {
  id: TabId;
  title: string;
  /** Shorter title for mobile UI */
  shortTitle: string;
  /** URL prefix(es) for matching active tab (longer/more specific prefixes match first) */
  prefix: string;
  /** Landing page for the tab (used when clicking the tab in the header) */
  defaultHref: string;
  /** Whether to show sidebar for this tab */
  hasSidebar: boolean;
}

export interface SidebarSection {
  title: string;
  items: SidebarPageItem[];
  /**
   * Prefix for the titles of the section's pages outside the sidebar (browser
   * tab, llms.txt), as a group gives its children: «MCP, Обзор».
   */
  titlePrefix?: string;
}

export interface SidebarPageItem {
  title: string;
  path: string;
  children?: SidebarPageItem[];
  /** External link (opens in new tab) */
  external?: boolean;
}

/** Header tabs (order matters for rendering) */
export const TABS: TabConfig[] = [
  {
    id: 'guides',
    title: 'Руководства',
    shortTitle: 'Руководства',
    prefix: '/guides',
    defaultHref: '/',
    hasSidebar: true,
  },
  {
    id: 'api',
    title: 'Документация API',
    shortTitle: 'API',
    prefix: '/api',
    defaultHref: '/api/overview',
    hasSidebar: true,
  },
  {
    id: 'apps',
    title: 'Приложения',
    shortTitle: 'Приложения',
    prefix: '/guides/apps',
    defaultHref: '/guides/apps/overview',
    hasSidebar: true,
  },
  {
    id: 'cli',
    title: 'CLI',
    shortTitle: 'CLI',
    prefix: '/guides/cli',
    defaultHref: '/guides/cli/overview',
    hasSidebar: true,
  },
  {
    id: 'sdk',
    title: 'SDK',
    shortTitle: 'SDK',
    prefix: '/guides/sdk',
    defaultHref: '/guides/sdk/overview',
    hasSidebar: true,
  },
  {
    id: 'n8n',
    title: 'n8n',
    shortTitle: 'n8n',
    prefix: '/guides/n8n',
    defaultHref: '/guides/n8n/overview',
    hasSidebar: true,
  },
  {
    id: 'updates',
    title: 'Обновления',
    shortTitle: 'Обновления',
    prefix: '/updates',
    defaultHref: '/updates',
    hasSidebar: true,
  },
];

/**
 * Developer Guides sidebar — top-level tab "Руководства".
 * Excludes apps, CLI, SDK, n8n (they live in their own tabs).
 * Home page is the first item.
 */
export const GUIDE_SECTIONS: SidebarSection[] = [
  {
    title: 'Инструменты',
    items: [
      { title: 'Главная', path: '/' },
      { title: 'Быстрый старт', path: '/guides/quickstart' },
      {
        title: 'AI-агенты',
        path: '/guides/ai-agents/overview',
        children: [
          { title: 'Обзор', path: '/guides/ai-agents/overview' },
          { title: 'Взаимодействие с агентом', path: '/guides/ai-agents/interaction' },
          { title: 'Агент следит за тредом', path: '/guides/ai-agents/watch-thread' },
          { title: 'Черновик вместо отправки', path: '/guides/ai-agents/drafts' },
          { title: 'Оформление ответов', path: '/guides/ai-agents/markdown' },
          { title: 'Скиллы', path: '/guides/ai-agents/skills' },
          { title: 'Плагин', path: '/guides/ai-agents/plugin' },
        ],
      },
      { title: 'Треды', path: '/guides/threads' },
      { title: 'Теги', path: '/guides/tags' },
    ],
  },
  {
    title: 'MCP',
    titlePrefix: 'MCP',
    items: [
      { title: 'Обзор', path: '/guides/mcp/overview' },
      { title: 'Подключение', path: '/guides/mcp/connect' },
      { title: 'Инструменты', path: '/guides/mcp/tools' },
    ],
  },
  {
    title: 'Боты и автоматизации',
    items: [
      {
        title: 'Боты',
        path: '/guides/bots/overview',
        children: [
          { title: 'Обзор', path: '/guides/bots/overview' },
          { title: 'Создание бота', path: '/guides/bots/setup' },
          { title: 'Общение с ботом', path: '/guides/bots/conversations' },
          { title: 'Интерактивный бот', path: '/guides/bots/interactive' },
          { title: 'Настройки бота', path: '/guides/bots/settings' },
          { title: 'Токены бота', path: '/guides/bots/tokens' },
          { title: 'Доступы к чатам и сообщениям', path: '/guides/bots/access' },
          { title: 'Витрина', path: '/guides/bots/showcase' },
          { title: 'Готовые примеры', path: '/guides/bots/examples' },
        ],
      },
      { title: 'Входящие вебхуки', path: '/guides/incoming-webhooks' },
      {
        title: 'Исходящие вебхуки',
        path: '/guides/webhook/overview',
        children: [
          { title: 'Обзор', path: '/guides/webhook/overview' },
          { title: 'Настройка и типы событий', path: '/guides/webhook/events' },
          { title: 'Безопасность и обработчик', path: '/guides/webhook/handler' },
          { title: 'Разработка и запуск обработчика', path: '/guides/webhook/deploy' },
          { title: 'Поллинг', path: '/guides/webhook/polling' },
        ],
      },
      { title: 'Кнопки в сообщениях', path: '/guides/buttons' },
      {
        title: 'Формы',
        path: '/guides/forms/overview',
        children: [
          { title: 'Обзор', path: '/guides/forms/overview' },
          { title: 'Блоки представлений', path: '/guides/forms/blocks' },
          { title: 'Обработка форм', path: '/guides/forms/handling' },
        ],
      },
      { title: 'Разворачивание ссылок', path: '/guides/link-previews' },
      {
        title: 'Авторизация от имени сотрудника',
        path: '/guides/oauth/overview',
        children: [
          { title: 'Обзор', path: '/guides/oauth/overview' },
          { title: 'Чек-лист запуска', path: '/guides/oauth/checklist' },
          { title: 'Настройка авторизации', path: '/guides/oauth/setup' },
          { title: 'Получение токена', path: '/guides/oauth/flow' },
          { title: 'Согласие и отзыв', path: '/guides/oauth/consent' },
        ],
      },
    ],
  },
  {
    title: 'Данные и безопасность',
    items: [
      { title: 'Агенты и MCP в пространстве', path: '/guides/agents-access' },
      { title: 'Экспорт сообщений', path: '/guides/export' },
      { title: 'DLP-система', path: '/guides/dlp' },
      { title: 'Шифрование и безопасный контур', path: '/guides/data-protection' },
      { title: 'Журнал аудита', path: '/guides/audit-events' },
    ],
  },
  {
    title: 'Справочники',
    items: [
      { title: 'Права и роли', path: '/guides/permissions' },
      { title: 'Форматирование текста', path: '/guides/markdown' },
    ],
  },
];

/** Apps tab sidebar — все страницы под /guides/apps */
export const APPS_SECTIONS: SidebarSection[] = [
  {
    title: 'Основы приложений',
    items: [
      { title: 'Обзор', path: '/guides/apps/overview' },
      { title: 'Первое приложение', path: '/guides/apps/quickstart' },
      { title: 'Готовые приложения', path: '/guides/apps/examples' },
      { title: 'Возможности и ограничения', path: '/guides/apps/capabilities' },
      { title: 'Работа с агентом', path: '/guides/apps/agents' },
      { title: 'Как устроено', path: '/guides/apps/concepts' },
      { title: 'Безопасность', path: '/guides/apps/security' },
    ],
  },
  {
    title: 'Для команды',
    items: [
      { title: 'Сотруднику', path: '/guides/apps/use' },
      { title: 'Администратору', path: '/guides/apps/admin' },
      { title: 'Настройки в Пачке', path: '/guides/apps/settings' },
    ],
  },
  {
    title: 'Данные и функции',
    items: [
      { title: 'Папка приложения', path: '/guides/apps/project' },
      { title: 'Данные', path: '/guides/apps/data' },
      { title: 'Изменение схемы', path: '/guides/apps/migrations' },
      { title: 'Сотрудник и роли в коде', path: '/guides/apps/users' },
      { title: 'Файлы', path: '/guides/apps/files' },
      { title: 'Задания и расписание', path: '/guides/apps/jobs' },
      { title: 'Кэш, блокировки и рассылка', path: '/guides/apps/recipes' },
    ],
  },
  {
    title: 'Экран',
    items: [
      { title: 'Интерфейс', path: '/guides/apps/interface' },
      { title: 'Компоненты', path: '/guides/apps/components' },
      { title: 'Блоки экрана', path: '/guides/apps/blocks' },
      { title: 'Вид и стиль', path: '/guides/apps/styles' },
      { title: 'Размеры и телефон', path: '/guides/apps/sizes' },
      { title: 'Экраны до загрузки', path: '/guides/apps/preview' },
    ],
  },
  {
    title: 'Интеграции',
    items: [
      { title: 'Бот и события', path: '/guides/apps/bot' },
      { title: 'Виджеты в сообщениях', path: '/guides/apps/widgets' },
      { title: 'API Пачки', path: '/guides/apps/pachca-api' },
      { title: 'Внешние сервисы', path: '/guides/apps/services' },
      { title: 'ИИ-помощник', path: '/guides/apps/assistant' },
      { title: 'Помощник по событию', path: '/guides/apps/assistant-scenarios' },
      { title: 'Вебхуки', path: '/guides/apps/webhooks' },
      { title: 'Внешний API и MCP', path: '/guides/apps/external-api' },
      { title: 'Вызов другого приложения', path: '/guides/apps/app-calls' },
    ],
  },
  {
    title: 'Загрузка и доступ',
    items: [
      { title: 'Версии и копии', path: '/guides/apps/versions' },
      { title: 'Права приложения и согласие', path: '/guides/apps/permissions' },
      { title: 'Доступ и управление', path: '/guides/apps/access' },
      { title: 'Отладка', path: '/guides/apps/debugging' },
    ],
  },
  {
    title: 'SDK и CLI',
    items: [
      { title: 'Команды', path: '/guides/apps/commands' },
      { title: 'Объявления функций', path: '/guides/apps/declarations' },
      { title: 'Функции и схема', path: '/guides/apps/functions' },
      { title: 'Хуки и window.pachca', path: '/guides/apps/client' },
      { title: 'Ошибки', path: '/guides/apps/errors' },
      { title: 'Лимиты', path: '/guides/apps/limits' },
    ],
  },
];

/** CLI tab sidebar — все страницы под /guides/cli */
export const CLI_SECTIONS: SidebarSection[] = [
  {
    title: 'Основы CLI',
    items: [
      { title: 'Обзор', path: '/guides/cli/overview' },
      { title: 'Установка', path: '/guides/cli/installation' },
      { title: 'Авторизация', path: '/guides/cli/authentication' },
    ],
  },
  {
    title: 'Руководства',
    items: [
      { title: 'Вывод', path: '/guides/cli/output' },
      { title: 'Флаги и скрипты', path: '/guides/cli/scripting' },
      { title: 'Файлы', path: '/guides/cli/files' },
      { title: 'Прямые запросы', path: '/guides/cli/api-requests' },
    ],
  },
  {
    title: 'Справочники',
    items: [{ title: 'Команды', path: '/guides/cli/commands' }],
  },
];

/** SDK tab sidebar — все страницы под /guides/sdk */
export const SDK_SECTIONS: SidebarSection[] = [
  {
    title: 'Основы SDK',
    items: [{ title: 'Обзор', path: '/guides/sdk/overview' }],
  },
  {
    title: 'Языки',
    items: [
      { title: 'TypeScript', path: '/guides/sdk/typescript' },
      { title: 'Python', path: '/guides/sdk/python' },
      { title: 'Go', path: '/guides/sdk/go' },
      { title: 'Kotlin', path: '/guides/sdk/kotlin' },
      { title: 'Swift', path: '/guides/sdk/swift' },
      { title: 'C#', path: '/guides/sdk/csharp' },
    ],
  },
];

/** n8n tab sidebar — все страницы под /guides/n8n */
export const N8N_SECTIONS: SidebarSection[] = [
  {
    title: 'Основы n8n',
    items: [
      { title: 'Обзор', path: '/guides/n8n/overview' },
      { title: 'Начало работы', path: '/guides/n8n/setup' },
    ],
  },
  {
    title: 'Руководства',
    items: [
      { title: 'Ресурсы и операции', path: '/guides/n8n/resources' },
      { title: 'Триггер', path: '/guides/n8n/trigger' },
      { title: 'Тестирование', path: '/guides/n8n/testing' },
      { title: 'Примеры workflow', path: '/guides/n8n/workflows' },
      { title: 'Продвинутые функции', path: '/guides/n8n/advanced' },
    ],
  },
  {
    title: 'Справочники',
    items: [
      { title: 'Устранение ошибок', path: '/guides/n8n/troubleshooting' },
      { title: 'Миграция с v1', path: '/guides/n8n/migration' },
    ],
  },
];

/**
 * API Reference sidebar — "Using the API" section.
 * The "Справочник методов" section is generated dynamically from OpenAPI.
 */
export const API_GUIDE_PAGES: SidebarPageItem[] = [
  { title: 'Обзор', path: '/api/overview' },
  { title: 'Авторизация', path: '/api/authorization' },
  { title: 'Запросы и ответы', path: '/api/requests-responses' },
  { title: 'Пагинация', path: '/api/pagination' },
  { title: 'Файлы', path: '/api/file-uploads' },
  { title: 'Ошибки', path: '/api/errors' },
  { title: 'Лимиты', path: '/api/limits' },
  { title: 'Модели', path: '/api/models' },
];

/**
 * Determine which tab is active based on the current pathname.
 * Iterates TABS in order of prefix length (longest first) so nested
 * paths like /guides/cli/* match the CLI tab before /guides matches Guides.
 */
export function getActiveTab(pathname: string): TabId | null {
  if (pathname === '/') return 'guides';

  const sorted = [...TABS].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const tab of sorted) {
    if (pathname === tab.prefix || pathname.startsWith(tab.prefix + '/')) {
      return tab.id;
    }
  }
  return null;
}

/**
 * Get the parent item title for a nested page (e.g. "n8n" for /guides/n8n/advanced).
 * Returns null for top-level pages. Used to disambiguate shared child titles like "Обзор".
 */
export function getNestedParentTitle(pathname: string): string | null {
  const allSections = [
    ...GUIDE_SECTIONS,
    ...APPS_SECTIONS,
    ...CLI_SECTIONS,
    ...SDK_SECTIONS,
    ...N8N_SECTIONS,
  ];
  for (const section of allSections) {
    for (const item of section.items) {
      if (!item.children) {
        if (section.titlePrefix && item.path === pathname) return section.titlePrefix;
        continue;
      }
      if (item.path === pathname) return item.title;
      for (const child of item.children) {
        if (child.path === pathname) return item.title;
      }
    }
  }
  return null;
}

/**
 * Page title for places outside the sidebar (browser tab, search results): the
 * parent group, section prefix or apps/CLI/SDK/n8n tab goes first, so a shared title
 * like "Обзор" reads as «MCP, Обзор» or «CLI, Обзор». Other pages keep their own title.
 */
export function getContextualTitle(pathname: string, title: string): string {
  const parent = getNestedParentTitle(pathname);
  if (parent) return `${parent}, ${title}`;
  const tab = getActiveTab(pathname);
  const tabTitle =
    tab === 'apps' || tab === 'cli' || tab === 'sdk' || tab === 'n8n'
      ? TABS.find((t) => t.id === tab)?.title
      : null;
  return tabTitle ? `${tabTitle}, ${title}` : title;
}

/**
 * Get the section title for a given pathname (for breadcrumb labels).
 */
export function getSectionTitle(pathname: string): string | null {
  const allSections = [
    { sections: GUIDE_SECTIONS },
    { sections: APPS_SECTIONS },
    { sections: CLI_SECTIONS },
    { sections: SDK_SECTIONS },
    { sections: N8N_SECTIONS },
  ];

  for (const { sections } of allSections) {
    for (const section of sections) {
      for (const item of section.items) {
        if (item.path === pathname) return item.children ? item.title : section.title;
        if (item.children) {
          for (const child of item.children) {
            if (child.path === pathname) return item.title;
          }
        }
      }
    }
  }

  // API guide pages
  for (const page of API_GUIDE_PAGES) {
    if (page.path === pathname) return 'Основы API';
  }

  // API method pages (starts with /api/ but not in guide pages)
  if (pathname.startsWith('/api/')) {
    return null; // Will be resolved from tag name in navigation
  }

  return null;
}

/**
 * Get the breadcrumb for mobile (Tab > Section > Page).
 */
export function getMobileBreadcrumb(pathname: string): { tab: string; section?: string } | null {
  const tab = getActiveTab(pathname);
  if (!tab) return null;

  const tabConfig = TABS.find((t) => t.id === tab);
  if (!tabConfig) return null;

  const section = getSectionTitle(pathname);

  return {
    tab: tabConfig.title,
    section: section || undefined,
  };
}
