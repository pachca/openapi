import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadOpenAPI } from '@pachca/openapi-parser';
import { generateApps, type AppsSpec } from '../src/apps.js';

const spec = loadOpenAPI(path.join(__dirname, '../../spec/openapi.yaml')) as unknown as AppsSpec;
const { source, ops, scopes } = generateApps(spec);

const tiny = (props: Record<string, { type: string }>, roles?: string[]): AppsSpec => ({
  paths: {
    '/x': {
      post: {
        operationId: 'X_create',
        tags: ['X'],
        'x-requirements': { scope: 'x:write', ...(roles ? { roles } : {}) },
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: props } } } },
        responses: { '201': { content: { 'application/json': { schema: { type: 'object', properties: { data: { type: 'string' } } } } } } },
      },
    },
  },
  components: {
    schemas: {
      OAuthScope: { type: 'string', enum: ['x:write'], 'x-app-scopes': ['x:write'], 'x-scope-roles': { x_write: ['owner', 'admin', 'bot'] } },
    },
  },
});

describe('apps: клиент API для встроенных приложений', () => {
  it('строка таблицы: метод, путь, скоуп, роли пользователя, двоичный ответ', () => {
    expect(ops['messages.createMessage']).toMatchObject({ method: 'POST', path: '/messages', scope: 'messages:create' });
    expect(ops['chats.listChats']).toMatchObject({ method: 'GET', scope: 'chats:read', roles: ['owner', 'admin', 'user', 'multi_guest'] });
    expect(ops['files.downloadFile']?.binary).toBe(true);
    expect(ops['chats.updateChatAvatar']?.multipart).toStrictEqual(['image']);
    expect(ops['messages.unfurl']).toMatchObject({ botOnly: true });
    expect(ops['messages.unfurl']?.roles).toBeUndefined();
  });

  it('только скоупы для приложений, без методов загрузки в хранилище и без перебора страниц', () => {
    for (const row of Object.values(ops)) expect(scopes[row.scope]).toBe(true);
    expect(Object.keys(ops).filter((k) => k.startsWith('files.'))).toStrictEqual(['files.downloadFile']);
    expect(Object.keys(ops).some((k) => k.endsWith('All'))).toBe(false);
    expect(scopes['bot_self:write']).toBe(false);
  });

  it('типы: ответ как в API, без развёртки data', () => {
    expect(source).toContain('export interface PachcaApi {');
    expect(source).toMatch(/createMessage: PachcaOp<"messages:create", false, \{[\s\S]*?\}, \{\n\s+data: Message;/);
    expect(source).toMatch(/entityId: number;/);
  });

  it('роли метода берутся из x-requirements.roles, иначе из x-scope-roles', () => {
    expect(generateApps(tiny({})).ops['x.create']).toStrictEqual({ method: 'POST', path: '/x', scope: 'x:write', roles: ['owner', 'admin'] });
    expect(generateApps(tiny({}, ['bot'])).ops['x.create']).toStrictEqual({ method: 'POST', path: '/x', scope: 'x:write', botOnly: true });
  });

  it('имя поля, которое не переводится в camelCase и обратно, роняет генерацию', () => {
    expect(() => generateApps(tiny({ a_B: { type: 'string' } }))).toThrow(/a_B/);
  });
});
