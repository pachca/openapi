import { PROTOCOL } from '@pachca/app-sdk';
import { artifact, build, SDK_VERSION, sources } from '@pachca/app-sdk/build';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { app, copy, json, patch } from './apps.js';

const dir = app('tasks');

describe('apps/tasks', () => {
  beforeAll(async () => {
    expect(await build(dir, { log: () => {} })).toMatchObject({ functions: 16, tables: 1, mode: 'production' });
  });

  test('app.json, functions: виды функций', () => {
    const fns = json(dir, 'app.json').functions;
    expect([...new Set(Object.values<{ kind: string }>(fns).map((f) => f.kind))].sort()).toEqual([
      'action', 'internalAction', 'internalMutation', 'job', 'mutation', 'pachcaEvent', 'query', 'webhook',
    ]);
  });

  test('app.json, functions: аргументы и результат как JSON Schema', () => {
    const fns = json(dir, 'app.json').functions;
    expect(fns['tasks.add'].args.required).toEqual(['text']);
    expect(fns['tasks.add'].args.additionalProperties).toBe(false);
    expect(fns['tasks.toggle'].args.properties.id['x-table']).toBe('tasks');
    expect(fns['tasks.toggle'].returns.type).toBe('boolean');
  });

  test('app.json, functions: вебхук без аргументов, с телом и проверкой адреса', () => {
    const fns = json(dir, 'app.json').functions;
    expect('args' in fns['tasks.orders']).toBe(false);
    expect(fns['tasks.crm'].webhook.body.required).toEqual(['order_id', 'status']);
    expect(fns['tasks.crm'].webhook.verify).toBe(true);
    expect(fns['tasks.orders'].webhook).toEqual({ signature: { header: 'X-Signature', secret: 'ORDERS_SECRET', value: '{hex}' }, allow: ['127.0.0.1', '10.0.0.0/8'] });
  });

  test('app.json, functions: событие Пачки', () => {
    expect(json(dir, 'app.json').functions['tasks.onMessage']).toEqual({ kind: 'pachcaEvent', docs: 'Задача из сообщения в чате', calls: ['tasks.addFromHook'], event: 'message.new' });
  });

  test('schema.json: поля, обязательные поля и индекс', () => {
    const tasks = json(dir, 'schema.json').tables.tasks;
    expect(Object.keys(tasks.document.properties).sort()).toEqual(['done', 'image', 'note', 'owner', 'text']);
    expect(tasks.document.required).toEqual(['text', 'done', 'owner']);
    expect(Object.keys(tasks.indexes)).toEqual(['by_owner']);
  });

  test('app.json: протокол, версия SDK и база первыми, функции последними', () => {
    const app = json(dir, 'app.json');
    expect(app).toMatchObject({ protocol: PROTOCOL, sdk: SDK_VERSION, db: true });
    expect(Object.keys(app).slice(0, 3)).toEqual(['protocol', 'sdk', 'db']);
    expect(Object.keys(app).at(-1)).toBe('functions');
    expect(existsSync(join(dir, 'dist/manifest.json')) || existsSync(join(dir, 'dist/functions.json'))).toBe(false);
  });

  test('app.js: один модуль без кода проверки', () => {
    const code = readFileSync(join(dir, 'dist/app.js'), 'utf8');
    expect(code).toMatch(/export\s*\{/);
    expect(code).not.toMatch(/arktype|jitless|node:/);
  });

  test('фронт собран Vite, скрипт с хэшем подключён в index.html', () => {
    expect(readdirSync(join(dir, 'dist/static')).sort()).toEqual(['assets', 'index.html']);
    const js = readdirSync(join(dir, 'dist/static/assets')).find((f) => f.endsWith('.js'));
    expect(readFileSync(join(dir, 'dist/static/index.html'), 'utf8')).toContain(`src="/assets/${js}"`);
    expect(readFileSync(join(dir, 'dist/static/index.html'), 'utf8')).toContain('<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />');
  });

  test('артефакт: всё из dist, статика в base64', () => {
    const a = artifact(dir);
    expect(Object.keys(a).sort()).toEqual(['app', 'code', 'schema', 'static']);
    expect(Buffer.from(a.static['index.html']!, 'base64').toString()).toContain('<div id="root">');
  });
});

test('v.union из литералов: в таблице, аргументах, результате и теле вебхука это строка со списком', async () => {
  const dir = copy('tasks', 'build-literals');
  patch(dir, 'schema.ts', 'export default', 'export const status = v.union(v.literal("open"), v.literal("done"));\n\nexport default');
  patch(dir, 'schema.ts', 'note: v.optional(v.string())', 'note: v.optional(v.string()), status: v.optional(status)');
  writeFileSync(
    join(dir, 'server/statuses.ts'),
    `import { v } from "@pachca/app-sdk/server";
import { query, webhook } from "../_generated/server";
import { status } from "../schema";
export const list = query({
  docs: "Статусы",
  callers: { ui: true },
  args: { status: v.optional(status), rows: v.array(v.object({ status })), team: v.union(v.literal("all"), v.id("tasks")) },
  returns: status,
  handler: (_ctx, args) => args.status ?? args.rows[0]?.status ?? "open",
});
export const first = query({ docs: "Первый статус", callers: { ui: true }, args: {}, returns: v.object({ status }), handler: async () => ({ status: "open" }) });
export const changed = webhook({ docs: "Статус из CRM", allow: ["10.0.0.0/8"], body: v.object({ status }), handler: (_ctx, req): void => void (req.body.status === "done") });
`
  );
  await build(dir, { log: () => {} });
  const list = { type: 'string', enum: ['open', 'done'] };
  const tasks = json(dir, 'schema.json').tables.tasks.document;
  expect(tasks.properties.status).toEqual(list);
  expect(tasks.required).not.toContain('status');
  const fns = json(dir, 'app.json').functions;
  expect(fns['statuses.list'].args).toMatchObject({
    properties: { status: list, rows: { items: { properties: { status: list } } }, team: { anyOf: [{ type: 'string', enum: ['all'] }, { 'x-table': 'tasks' }] } },
    required: ['rows', 'team'],
  });
  expect(fns['statuses.list'].returns).toEqual(list);
  expect(fns['statuses.first'].returns.properties.status).toEqual(list);
  expect(fns['statuses.changed'].webhook.body.properties.status).toEqual(list);
});

describe('функции по экспортам модулей', () => {
  test('псевдоним, реэкспорт и общий код в подпапке; обычные экспорты не функции', async () => {
    const dir = copy('tasks', 'build-exports');
    writeFileSync(join(dir, 'server/lib.ts'), 'import { query } from "../_generated/server";\nexport const hidden = query({ docs: "x", callers: { ui: true }, args: {}, handler: () => 1 });\n');
    writeFileSync(
      join(dir, 'server/extra.ts'),
      'import { query } from "../_generated/server";\nconst pingImpl = query({ docs: "x", callers: { ui: true }, args: {}, handler: () => "pong" });\nexport { pingImpl as ping };\nexport { hidden as fromLib } from "./lib";\nexport const plain = 42;\nexport function helper() { return 1; }\n'
    );
    await build(dir, { log: () => {} });
    const fns = json(dir, 'app.json').functions;
    expect(fns['extra.ping']).toMatchObject({ kind: 'query' });
    expect(fns['extra.fromLib']).toMatchObject({ kind: 'query' });
    expect(fns['lib.hidden']).toMatchObject({ kind: 'query' });
    expect(fns['extra.plain']).toBeUndefined();
    expect(fns['extra.helper']).toBeUndefined();
  });
});

test('исходники версии: только вошедшее в сборку и файлы проекта', async () => {
  const dir = copy('tasks', 'build-sources');
  writeFileSync(join(dir, '.env'), 'TOKEN=secret\n');
  writeFileSync(join(dir, '.npmrc'), '//registry/:_authToken=secret\n');
  writeFileSync(join(dir, 'notes.md'), 'заметки\n');
  mkdirSync(join(dir, 'scripts'));
  writeFileSync(join(dir, 'scripts/seed.ts'), 'export {};\n');
  mkdirSync(join(dir, 'public'));
  writeFileSync(join(dir, 'public/logo.txt'), 'logo\n');
  writeFileSync(join(dir, 'package.json'), '{"private":true}\n');
  await build(dir, { log: () => {} });
  const files = Object.keys(sources(dir));
  expect(files).toEqual(expect.arrayContaining(['package.json', 'schema.ts', 'index.html', 'server/tasks.ts', 'src/main.tsx', 'src/styles.css', 'public/logo.txt']));
  expect(files.filter((f) => /^\.env|^\.npmrc|^notes|^scripts\/|_generated|dist\/|node_modules/.test(f))).toEqual([]);
});

test('режим сборки берёт переменные VITE_ из .env.<режим> в сервер и фронт', async () => {
  const dir = copy('tasks', 'build-env-mode');
  writeFileSync(join(dir, '.env.staging'), 'VITE_STAND=stand-staging\n');
  writeFileSync(join(dir, '.env.production'), 'VITE_STAND=stand-production\n');
  patch(dir, 'server/tasks.ts', 'return { total: tasks.length,', 'return { stand: import.meta.env.VITE_STAND, total: tasks.length,');
  patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\ndocument.title = import.meta.env.VITE_STAND;');
  expect(await build(dir, { mode: 'staging', log: () => {} })).toMatchObject({ mode: 'staging' });
  const front = readdirSync(join(dir, 'dist/static/assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dir, 'dist/static/assets', f), 'utf8')).join('');
  const server = readFileSync(join(dir, 'dist/app.js'), 'utf8');
  for (const code of [server, front]) {
    expect(code).toContain('stand-staging');
    expect(code).not.toContain('stand-production');
  }
});

test('приложение без фронта: страница-заглушка из public/index.html', async () => {
  const dir = copy('tasks', 'build-public-only');
  rmSync(join(dir, 'index.html'));
  rmSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'public'));
  writeFileSync(join(dir, 'public/index.html'), '<p>Приложение работает в чате</p>\n');
  await build(dir, { log: () => {} });
  expect(readdirSync(join(dir, 'dist/static'))).toEqual(['index.html']);
  expect(readFileSync(join(dir, 'dist/static/index.html'), 'utf8')).toContain('Приложение работает в чате');
});
