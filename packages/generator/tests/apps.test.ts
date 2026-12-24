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
  it('строка таблицы: метод, путь, скоуп, только бот, двоичный ответ', () => {
    expect(ops['messages.createMessage']).toMatchObject({ method: 'POST', path: '/messages', scope: 'messages:create' });
    expect(ops['chats.listChats']).toStrictEqual({ method: 'GET', path: '/chats', scope: 'chats:read' });
    expect(ops['files.downloadFile']?.binary).toBe(true);
    expect(ops['chats.updateChatAvatar']?.multipart).toStrictEqual(['image']);
    expect(ops['messages.unfurl']).toMatchObject({ botOnly: true });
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

  it('роли метода из x-requirements.roles, иначе из x-scope-roles: в описании, в таблице только «только бот»', () => {
    const app = generateApps(tiny({}));
    expect(app.ops['x.create']).toStrictEqual({ method: 'POST', path: '/x', scope: 'x:write' });
    expect(app.source).toContain('роли owner, admin');
    expect(generateApps(tiny({}, ['bot'])).ops['x.create']).toStrictEqual({ method: 'POST', path: '/x', scope: 'x:write', botOnly: true });
  });

  it('имя поля, которое не переводится в camelCase и обратно, роняет генерацию', () => {
    expect(() => generateApps(tiny({ a_B: { type: 'string' } }))).toThrow(/a_B/);
  });

  it('описания для модели: методы с файлами пропущены, имена полей из аргументов, ссылок нет', () => {
    const { tools, toolCount } = generateApps(spec);
    expect(toolCount).toBe(Object.values(ops).filter((row) => !row.binary && !row.multipart).length);
    expect(tools).not.toContain('export const downloadFile');
    expect(tools).toContain('export const listTasks: SourceOf<PachcaApi["tasks"]["listTasks"]> = {"method":"tasks.listTasks"');
    expect(tools).toContain('"performerIds":{"type":"array","items":{"type":"integer"}');
    expect(tools).not.toMatch(/\]\((GET|POST|PUT|DELETE) /);
  });

  it('имена аргументов в описаниях как в TypeScript, значения, коды и упоминания остаются', () => {
    const { tools } = generateApps(spec);
    const row = (name: string) => tools.split('\n').find((line) => line.startsWith(`export const ${name}:`))!;
    expect(row('createMessage')).toContain('`entityType: \\"discussion\\"`');
    expect(row('createMessage')).toContain('если fileType указан как image');
    expect(row('createMessage')).toContain('`<@user_id>`');
    expect(row('createMessage')).toContain('с кодом `wrong_params`');
    expect(row('createTask')).toContain('`allDay: true`');
    expect(row('listChats')).toContain('`sort=last_message_at&order=desc`');
    expect(row('listChats')).toContain('`meta.paginate.nextPage`');
  });

  it('у метода есть схема ответа, у пустого ответа null', () => {
    const { tools } = generateApps(spec);
    expect(tools).toMatch(/export const listTasks: .*"returns":\{"type":"object","properties":\{"data":\{"type":"array","items":\{"type":"object","properties":\{"id"/);
    expect(tools).toMatch(/export const pinMessage: .*"returns":\{"type":"null"\}\};/);
  });

  it('описание для модели: длинный текст режется по предложениям, рекурсивная схема роняет генерацию', () => {
    const about = (description: string) => generateApps(tiny({ a: { type: 'string', description } as { type: string } }));
    const sentence = 'Одно предложение о поле. ';
    const { tools, shortened } = about(sentence.repeat(40));
    expect(tools).toContain(`"a":{"type":"string","description":"${sentence.repeat(16).trim()}"}`);
    expect(shortened).toEqual(['x.create body.a']);
    expect(about(sentence).shortened).toEqual([]);

    const loop = tiny({ a: { $ref: '#/components/schemas/Node' } as unknown as { type: string } });
    loop.components.schemas.Node = { type: 'object', properties: { child: { $ref: '#/components/schemas/Node' } } };
    expect(() => generateApps(loop)).toThrow(/Node ссылается сама на себя/);
  });
});
