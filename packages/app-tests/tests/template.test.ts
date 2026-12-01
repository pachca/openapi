import { build, check, scaffold, TEMPLATE_DIR } from '@pachca/app-sdk/build';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, test } from 'vitest';
import { json, tmp } from './apps.js';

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

test('собирается: заметки, задание, вебхук и событие Пачки', async () => {
  await build(dir, { skipCheck: true, log: () => {} });
  const fns = json(dir, 'functions.json');
  expect(fns['notes.send'].kind).toBe('job');
  expect(fns['hooks.incoming']).toMatchObject({ kind: 'webhook', body: { required: ['owner', 'text'] } });
  expect(fns['bot.onMessage']).toEqual({ kind: 'pachcaEvent', event: 'message.new' });
  expect(json(dir, 'manifest.json')).toMatchObject({ description: name, pachca: { events: ['message.new'] }, webhooks: { incoming: {} } });
});
