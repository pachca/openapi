import { build, check, scaffold, TEMPLATE_DIR } from '@pachca/app-sdk/build';
import * as ui from '@pachca/app-react/ui';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, test } from 'vitest';
import { json, tmp } from './apps.js';
import { reportsContract } from './reports.js';

const dir = tmp('template');
const name = 'Заметки "<команды>"';

beforeAll(() => {
  rmSync(dir, { recursive: true, force: true });
  scaffold(dir, { name });
});

test('название подставлено с экранированием, .gitignore на месте', () => {
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('<title>Заметки &#34;&#60;команды&#62;&#34;</title>');
  expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toContain('_generated/');
  expect(existsSync(join(dir, 'gitignore'))).toBe(false);
  expect(existsSync(join(dir, 'AGENTS.md'))).toBe(true);
});

test('файлы шаблона не перезаписывает', () => {
  expect(() => scaffold(dir, { name: 'x' })).toThrow('уже есть');
});

test('check проходит', async () => {
  expect(await check(dir)).toEqual({ ok: true, problems: [] });
});

const START = '<!-- pachca-app:start -->';
const END = '<!-- pachca-app:end -->';
const sdkText = () => readFileSync(join(TEMPLATE_DIR, 'AGENTS.md'), 'utf8').trimEnd();
const agents = () => readFileSync(join(dir, 'AGENTS.md'), 'utf8');

test('AGENTS.md: текст SDK между метками, место для заметок', () => {
  const text = agents();
  expect(text.startsWith(`${START}\n${sdkText()}\n${END}\n`)).toBe(true);
  expect(text).toContain('## Заметки этого приложения');
});

test('AGENTS.md: check обновляет блок SDK и не трогает заметки', async () => {
  const path = join(dir, 'AGENTS.md');
  writeFileSync(path, `# Моё\n\nдо меток\n\n${START}\nстарый текст SDK\n${END}\n\nмои правила\n`);
  await check(dir);
  expect(agents()).toBe(`# Моё\n\nдо меток\n\n${START}\n${sdkText()}\n${END}\n\nмои правила\n`);
});

test('AGENTS.md без меток: блок SDK добавляется в начало, удалённый файл не создаётся', async () => {
  const path = join(dir, 'AGENTS.md');
  writeFileSync(path, 'мои правила\n');
  await check(dir);
  expect(agents()).toBe(`${START}\n${sdkText()}\n${END}\n\nмои правила\n`);
  rmSync(path);
  await check(dir);
  expect(existsSync(path)).toBe(false);
});

// Агент, который подгружает AGENTS.md сам, берёт начало файла (Codex по умолчанию 32 КБ): совет дочитать файл должен туда попасть.
test('AGENTS.md: совет прочитать файл целиком в первых 32 КБ', () => {
  const text = `${START}\n${sdkText()}`;
  const at = text.indexOf('прочитайте его целиком частями по 100 строк');
  expect(at).toBeGreaterThan(0);
  expect(Buffer.byteLength(text.slice(0, at + 200))).toBeLessThan(32 * 1024);
  expect(Buffer.byteLength(text)).toBeGreaterThan(32 * 1024);
});

test('AGENTS.md называет все компоненты, а в скобках их свойства', () => {
  const dist = dirname(createRequire(import.meta.url).resolve('@pachca/app-react/ui'));
  const section = sdkText().split('\n## ').find((part) => part.startsWith('Вид и тема'))!;
  expect(Object.keys(ui).filter((name) => !new RegExp(`\\b${name}\\b`).test(section))).toEqual([]);
  const listed = [...section.replace(/\{[^{}]*\}(\[\])?/g, '').matchAll(/\b([A-Z]\w+)\(([^()]*)\)/g)].filter(([, name]) => name! in ui);
  expect(listed.length).toBeGreaterThan(40);
  for (const [, name, props] of listed) {
    const types = readFileSync(join(dist, `${name}.d.ts`), 'utf8');
    for (const [prop] of props!.replace(/: [^,]*/g, '').matchAll(/\w+/g)) expect(types, `${name}: ${prop}`).toMatch(new RegExp(`\\b${prop}\\??:`));
  }
});

// Агент копирует код из AGENTS.md. Первая строка блока называет файл, блок без неё это тело обработчика.
test('AGENTS.md: код из блоков проходит check', async () => {
  const code = tmp('agents-code');
  rmSync(code, { recursive: true, force: true });
  scaffold(code, { name: 'Код' });
  const names = (text: string, from: string[]) => from.filter((name) => new RegExp(`\\b${name}\\b`).test(text)).join(', ');
  const server = (text: string) =>
    `import { ${names(text, ['err', 'http', 'ok', 'v'])} } from "@pachca/app-sdk/server";\nimport { ${names(text, ['action', 'job', 'mutation', 'query', 'widget'])} } from "../_generated/server";\n${/\bapi\./.test(text) ? 'import { api } from "../_generated/api";\n' : ''}${text}`;
  const files: string[] = [];
  for (const [, indent, body] of sdkText().matchAll(/^( *)```tsx?\n([\s\S]*?)^ *```$/gm)) {
    const text = body!.replaceAll(new RegExp(`^${indent}`, 'gm'), '');
    const file = /^\/\/ (\S+\.tsx?)\n/.exec(text)?.[1] ?? 'server/message.ts';
    files.push(file);
    const full = file !== 'server/message.ts' ? text : `export const send = action({ docs: "Пишет в чат", callers: { ui: true }, pachca: { bot: ["messages:create"], user: ["chats:read"] }, args: { chatId: v.number() }, handler: async (ctx, { chatId }) => {\n${text}return ok({ message, data });\n} });\n`;
    writeFileSync(join(code, file), file.startsWith('server/') ? server(full) : full);
  }
  expect(files.sort()).toEqual(['apps.ts', 'server/card.ts', 'server/mail.ts', 'server/message.ts', 'server/sales.ts', 'src/screens/Tasks.tsx']);
  // То, на что блоки ссылаются: таблицы и функции задач и опросов
  writeFileSync(join(code, 'schema.ts'), readFileSync(join(code, 'schema.ts'), 'utf8').replace('defineSchema({', `defineSchema({
  letters: defineTable({ text: v.string(), mail: v.string() }),
  tasks: defineTable({ text: v.string(), owner: v.string() }),
  polls: defineTable({ title: v.string() }),`));
  writeFileSync(join(code, 'server/polls.ts'), server(`export const get = query({ docs: "Опрос", callers: { ui: true }, db: { read: ["polls"] }, args: { id: v.id("polls") }, handler: async (ctx, { id }) => {
  const poll = await ctx.db.get("polls", id).unwrapOr(null);
  return poll ? ok(poll) : err({ code: "not_found", status: 404, message: "Опроса нет" });
} });
export const vote = mutation({ docs: "Голос", callers: { ui: true }, args: { id: v.id("polls") }, handler: async () => ok() });
`));
  writeFileSync(join(code, 'server/tasks.ts'), server(`export const list = query({ docs: "Задачи", callers: { ui: true }, db: { read: ["tasks"] }, args: {}, handler: (ctx) => ctx.db.query("tasks").take(100) });
export const get = query({ docs: "Задача", callers: { ui: true }, db: { read: ["tasks"] }, args: { id: v.id("tasks") }, handler: (ctx, { id }) => ctx.db.get("tasks", id) });
export const add = mutation({ docs: "Новая задача", callers: { ui: true }, db: { write: ["tasks"] }, args: { text: v.string() }, handler: (ctx, { text }) => ctx.db.insert("tasks", { text, owner: ctx.actor?.id ?? "" }) });
export const search = action({ docs: "Поиск", callers: { ui: true }, args: { text: v.string() }, handler: async (_ctx, { text }) => ok(text) });
`));
  expect(await check(code, { loadContract: async () => reportsContract('agents-reports') })).toEqual({ ok: true, problems: [] });
});

test('AGENTS.md: адрес вебхука как на странице о вебхуках', () => {
  const page = readFileSync(fileURLToPath(new URL('../../../apps/docs/content/guides/apps/webhooks.mdx', import.meta.url)), 'utf8');
  const address = /https:\/\/pachca-app-<id>\.[a-z.-]+\/_hooks\/<имя>/;
  const site = page.match(address)?.[0];
  expect(site).toBeDefined();
  expect(sdkText().match(address)?.[0]).toBe(site);
});

test('собирается: заметки, вебхук и событие Пачки', async () => {
  await build(dir, { skipCheck: true, log: () => {} });
  const app = json(dir, 'app.json');
  const fns = app.functions;
  expect(fns['notes.update'].kind).toBe('mutation');
  expect(fns['hooks.incoming']).toMatchObject({ kind: 'webhook', webhook: { body: { required: ['owner', 'text'] } } });
  expect(fns['hooks.incoming'].webhook).toMatchObject({ signature: { header: 'X-Signature', secret: 'INCOMING_SECRET', value: '{hex}' } });
  expect(fns['bot.onMessage']).toMatchObject({ kind: 'pachcaEvent', match: { event: 'message.new', addressing: ['direct', 'mention', 'reply'] }, pachca: { bot: ['messages:create'] }, calls: ['hooks.addFromHook'] });
  expect(app).toMatchObject({ db: true });
});
