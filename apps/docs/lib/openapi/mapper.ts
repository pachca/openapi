import type { Endpoint } from './types';
import { toSlug } from '../utils/transliterate';

// Overrides for auto-generated command URLs that produce ugly names.
// Key: "METHOD /path", value: "/section/action" for the CLI URL.
const OPERATION_OVERRIDES: Record<string, string> = {
  // Функции приложения: путь /app_functions/{app_id}/{fn} дал бы безликие слаги, а чтение и вызов отличаются методом.
  'GET /apps/search': '/api/apps/search',
  'GET /app_functions/{app_id}': '/api/app-functions/list',
  'GET /app_functions/{app_id}/search': '/api/app-functions/search',
  'GET /app_functions/{app_id}/{fn}': '/api/app-functions/read',
  'POST /app_functions/{app_id}/{fn}': '/api/app-functions/call',
  'GET /messages/{id}/read_member_ids': '/api/read-member/list-readers',
  'GET /profile/status': '/api/profile/get-status',
  'GET /users/{user_id}/status': '/api/users/get-status',
  'POST /bots/{id}/recreate_token': '/api/bots/recreate-token',
  'POST /bot/recreate_token': '/api/bots/recreate-token-self',
  // IA renames: дробление тега Common + перенос token-info/unfurl в профильные разделы.
  // URL пиним явно, т.к. от слага зависит и имя CLI-команды.
  'POST /video_room_links': '/api/chats/create-video-room-link',
  'POST /video_rooms/{video_room_id}/recording': '/api/chats/start-video-call-recording',
  'DELETE /video_rooms/{video_room_id}/recording': '/api/chats/stop-video-call-recording',
  'POST /chats/exports': '/api/chats/request-export',
  'GET /chats/exports/{id}': '/api/chats/download-export',
  'POST /uploads': '/api/files/uploads',
  'POST /direct_url': '/api/files/direct-url',
  'GET /custom_properties': '/api/custom-properties/list',
  'GET /oauth/token/info': '/api/oauth/token-info',
  // Шаги OAuth: без пина обмен кода дал бы слаг create, а отзыв — безликий по пути.
  'POST /oauth/token': '/api/oauth/exchange-token',
  'POST /oauth/revoke': '/api/oauth/revoke-token',
  'POST /messages/{id}/link_previews': '/api/messages/unfurl',
  // Инвентаризация пространства: без пина слаг совпал бы со списками своих чатов и ботов.
  'GET /company/chats': '/api/chats/list-company',
  'GET /company/bots': '/api/bots/list-company',
  // История сообщения владельца: без пина слаг выводился бы из последнего сегмента пути.
  'GET /company/messages/{id}/history': '/api/messages/get-history',
  // Ответ на отправку формы: без пина POST даёт префикс add, и команда читается как создание.
  'POST /views/{view_id}/submit_response': '/api/views/submit-response',
  // Токены, каталог прав и секрет клиента бота: вложенные пути под /bots/{id} дали бы безликие слаги.
  'GET /bots/{id}/tokens': '/api/bots/list-tokens',
  'POST /bots/{id}/tokens': '/api/bots/create-token',
  'PUT /bots/{id}/tokens/{token_id}': '/api/bots/update-token',
  'POST /bots/{id}/tokens/{token_id}/reissue': '/api/bots/reissue-token',
  'DELETE /bots/{id}/tokens/{token_id}': '/api/bots/delete-token',
  'GET /bots/{id}/scopes': '/api/bots/list-scopes',
  'POST /bots/{id}/rotate_client_secret': '/api/bots/rotate-client-secret',
  'PUT /chats/{id}/unread': '/api/chats/mark-unread',
  'PUT /chats/{id}/read': '/api/chats/mark-read',
  // Свой профиль: без пина PUT /profile получил бы тот же слаг get, что и GET.
  'PUT /profile': '/api/profile/update',
  // Пространство: без пина PUT /company получил бы тот же слаг get, что и GET,
  // а перевыпуск ссылки читался бы как create-invite-link, хотя прежняя ссылка перестаёт работать.
  'PUT /company': '/api/company/update',
  'POST /company/invite_link': '/api/company/reissue-invite-link',
  // Приложения: вложенные пути под /apps/{id} дали бы безликие слаги.
  'POST /apps/{id}/versions': '/api/apps/create-version',
  'GET /apps/{id}/source': '/api/apps/get-source',
  'GET /apps/{id}/bots': '/api/apps/list-bots',
  'PUT /apps/{id}/bots/{name}': '/api/apps/set-bot',
  'DELETE /apps/{id}/bots/{name}': '/api/apps/delete-bot',
  'GET /apps/{id}/schedules': '/api/apps/list-schedules',
  'POST /apps/{id}/schedules/{schedule_id}/pause': '/api/apps/pause-schedule',
  'POST /apps/{id}/schedules/{schedule_id}/resume': '/api/apps/resume-schedule',
  'POST /apps/{id}/schedules/{schedule_id}/cancel': '/api/apps/cancel-schedule',
  'POST /apps/{id}/schedules/{schedule_id}/stop': '/api/apps/stop-schedule',
  'GET /apps/{id}/dependencies': '/api/apps/get-dependencies',
  'GET /apps/{id}/contract': '/api/apps/list-functions',
  'GET /apps/{id}/limits': '/api/apps/get-limits',
  'GET /apps/{id}/logs': '/api/apps/list-logs',
  'GET /apps/{id}/secrets': '/api/apps/list-secrets',
  'PUT /apps/{id}/secrets/{name}': '/api/apps/set-secret',
  'DELETE /apps/{id}/secrets/{name}': '/api/apps/delete-secret',
  'GET /apps/{id}/access': '/api/apps/get-access',
  'PUT /apps/{id}/access': '/api/apps/update-access',
  'GET /apps/{id}/audiences': '/api/apps/list-audiences',
  'PUT /apps/{id}/audiences/{name}': '/api/apps/update-audience',
  'GET /apps/{id}/connectors': '/api/apps/list-connectors',
  'PUT /apps/{id}/connectors/{name}': '/api/apps/set-connector',
  'DELETE /apps/{id}/connectors/{name}': '/api/apps/delete-connector',
};

export function generateUrlFromOperation(endpoint: Endpoint): string {
  const key = `${endpoint.method} ${endpoint.path}`;
  if (OPERATION_OVERRIDES[key]) return OPERATION_OVERRIDES[key];

  const tag = endpoint.tags[0] || 'common';
  const section = tagToUrlSegment(tag);
  let action = extractActionFromEndpoint(endpoint);

  // Strip redundant section name from action suffix.
  // e.g., section "members": "list-members" → "list", "remove-member" → "remove"
  const sectionSingular = section.replace(/s$/, '');
  if (action.endsWith(`-${section}`)) {
    action = action.slice(0, -(section.length + 1));
  } else if (sectionSingular !== section && action.endsWith(`-${sectionSingular}`)) {
    action = action.slice(0, -(sectionSingular.length + 1));
  }

  // Fix self-referential actions: GET /profile → "profile/profile" → "profile/get"
  if (action === section) {
    action = 'get';
  }

  // For "common" section: single-segment paths use the resource name as action
  // to avoid ambiguous commands like "pachca common list" or "pachca common create".
  // Multi-segment paths (exports, etc.) already generate descriptive names via specialActionMap.
  const BARE_CRUD_VERBS = new Set(['list', 'create', 'get', 'update', 'delete']);
  if (section === 'common' && BARE_CRUD_VERBS.has(action)) {
    const pathSegments = endpoint.path.split('/').filter((s) => s);
    const lastStatic = pathSegments.filter((s) => !s.startsWith('{')).pop() ?? '';
    if (lastStatic) {
      action = lastStatic.replace(/_/g, '-');
    }
  }

  return `/api/${section}/${action}`;
}

/**
 * Extracts action from endpoint based on path structure and HTTP method.
 * This approach is universal and doesn't rely on specific operationIds.
 *
 * The URL format is: /{section}/{action}[-{sub-action}]
 *
 * Examples:
 * - GET /chats → list
 * - GET /chats/{id} → get
 * - POST /chats → create
 * - PUT /chats/{id} → update
 * - DELETE /chats/{id} → delete
 * - PUT /chats/{id}/archive → archive
 * - POST /chats/{id}/members → add-members
 * - GET /chats/{id}/members → list-members
 * - DELETE /chats/{id}/members/{user_id} → remove-member
 * - POST /uploads → uploads (special action-only path)
 */
function extractActionFromEndpoint(endpoint: Endpoint): string {
  const method = endpoint.method;
  const path = endpoint.path;

  // Split path into segments
  const segments = path.split('/').filter((seg) => seg);

  // Separate parameter segments (like {id}) from static segments
  const staticSegments = segments.filter((seg) => !seg.startsWith('{'));
  const hasIdParameter = segments.some((seg) => seg.startsWith('{'));

  // Get the last static segment (action indicator)
  const lastStaticSegment = staticSegments[staticSegments.length - 1];

  // If we have more than one static segment, it means we have a sub-resource or action
  if (staticSegments.length > 1) {
    const subResource = lastStaticSegment.replace(/_/g, '-');

    // Check if there's a parameter between the resource and sub-resource
    // e.g., /messages/{id}/reactions has {id} between messages and reactions
    const lastSegmentIndex = segments.lastIndexOf(lastStaticSegment);
    const hasPreviousParam = lastSegmentIndex > 0 && segments[lastSegmentIndex - 1].startsWith('{');

    // Special case: /messages/{id}/pin with POST/DELETE should be pin/unpin
    if (subResource === 'pin') {
      return method === 'POST' ? 'pin' : 'unpin';
    }

    // Action-only sub-paths: return the verb directly regardless of HTTP method
    // e.g., PUT /chats/{id}/archive → "archive", DELETE /chats/{id}/leave → "leave"
    const ACTION_ONLY_VERBS = ['archive', 'unarchive', 'leave', 'open'];
    if (ACTION_ONLY_VERBS.includes(subResource)) {
      return subResource;
    }

    // If there's a parameter after the sub-resource (e.g., /chats/{id}/members/{user_id})
    // it's typically a single-item operation (get/update/delete)
    const hasTrailingParam = lastSegmentIndex < segments.length - 1;

    if (hasTrailingParam) {
      // Operations on a specific item of a sub-resource
      const actionMap: Record<string, string> = {
        GET: `get-${subResource}`,
        PUT: `update-${subResource}`,
        PATCH: `update-${subResource}`,
        DELETE: `remove-${subResource.replace(/s$/, '')}`, // Remove trailing 's' for singular
        POST: `add-${subResource}`,
      };
      return actionMap[method] || subResource;
    } else {
      // Operations on a collection of sub-resource
      const actionMap: Record<string, string> = {
        GET: `list-${subResource}`,
        POST: `add-${subResource}`,
        PUT: `update-${subResource}`,
        PATCH: `update-${subResource}`,
        DELETE: `remove-${subResource}`,
      };

      // If no previous param, it might be a special action (like /chats/exports)
      if (!hasPreviousParam) {
        // For paths like /chats/exports (no {id} before exports)
        const specialActionMap: Record<string, string> = {
          GET: subResource.endsWith('s') ? `list-${subResource}` : `get-${subResource}`,
          POST: subResource === 'exports' ? 'request-export' : `create-${subResource}`,
          PUT: `update-${subResource}`,
          DELETE: `delete-${subResource}`,
        };
        return specialActionMap[method] || subResource;
      }

      return actionMap[method] || subResource;
    }
  }

  // Single-segment paths - check if it's a standard CRUD resource or action-only endpoint
  // Standard CRUD resources follow pattern: /resource and /resource/{id}
  // Action-only endpoints: non-plural names like /direct_url
  const isStandardResource = lastStaticSegment.endsWith('s') || hasIdParameter;

  if (!isStandardResource && !hasIdParameter) {
    // Special action-only endpoint (e.g., /direct_url)
    // Use the path itself as the action name
    return lastStaticSegment.replace(/_/g, '-');
  }

  // Standard CRUD operations on the main resource
  const crudActions: Record<string, (hasParam: boolean) => string> = {
    GET: (hasParam) => (hasParam ? 'get' : 'list'),
    POST: () => 'create',
    PUT: () => 'update',
    PATCH: () => 'update',
    DELETE: () => 'delete',
  };

  const actionFn = crudActions[method];
  if (actionFn) {
    return actionFn(hasIdParameter);
  }

  // Fallback - should rarely happen
  return 'operation';
}

export function generateTitle(endpoint: Endpoint): string {
  // Use summary if available - this is usually the "full name" in YAML
  if (endpoint.summary) {
    return endpoint.summary;
  }

  // Use only the first line of description as title
  if (endpoint.description) {
    const firstLine = endpoint.description.split('\n')[0].trim();
    return firstLine;
  }

  // Generate from operationId
  return generateTitleFromOperationId(endpoint.id);
}

// Get description without the title (first line)
export function getDescriptionWithoutTitle(endpoint: Endpoint): string | undefined {
  if (!endpoint.description) {
    return undefined;
  }

  const lines = endpoint.description.split('\n');

  // If there's only one line, return undefined (no additional description)
  if (lines.length <= 1) {
    return undefined;
  }

  // Skip the first line (title) and join the rest
  const descriptionLines = lines.slice(1).join('\n').trim();

  return descriptionLines || undefined;
}

function tagToUrlSegment(tag: string): string {
  return toSlug(tag);
}

function generateTitleFromOperationId(operationId: string): string {
  // Extract action part from operationId (e.g., "MessagesOperations_getMessages" -> "getMessages")
  const parts = operationId.split('_');
  const actionPart = parts.length > 1 ? parts[1] : operationId;

  // Convert camelCase to words with spaces
  return actionPart.replace(/([A-Z])/g, ' $1').trim();
}

export function groupEndpointsByTag(endpoints: Endpoint[]): Map<string, Endpoint[]> {
  const groups = new Map<string, Endpoint[]>();

  for (const endpoint of endpoints) {
    const tag = endpoint.tags[0] || 'Общее';
    if (!groups.has(tag)) {
      groups.set(tag, []);
    }
    groups.get(tag)!.push(endpoint);
  }

  return groups;
}
