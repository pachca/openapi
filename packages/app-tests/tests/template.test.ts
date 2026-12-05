import { build, check, scaffold, TEMPLATE_DIR } from '@pachca/app-sdk/build';
import * as ui from '@pachca/app-react/ui';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

// Переход на компоненты в AGENTS.md ставит экран ошибки так же, как роутер заготовки: свой errorComponent корня важнее общего.
test('AGENTS.md: экран ошибки при переходе на компоненты как в роутере заготовки', () => {
  const router = readFileSync(join(TEMPLATE_DIR, 'src', 'router.tsx'), 'utf8');
  const line = router.match(/defaultErrorComponent: .*\/>/)?.[0];
  expect(line).toBeDefined();
  expect(router).not.toMatch(/\berrorComponent\b/);
  expect(sdkText()).toContain(`\`${line}\``);
});

test('AGENTS.md: адрес вебхука как на странице объявлений', () => {
  const page = readFileSync(fileURLToPath(new URL('../../../apps/docs/content/guides/apps/declarations.mdx', import.meta.url)), 'utf8');
  const address = /https:\/\/pachca-app-<id>\.[a-z.-]+\/_hooks\/<имя>/;
  const site = page.match(address)?.[0];
  expect(site).toBeDefined();
  expect(sdkText().match(address)?.[0]).toBe(site);
});

test('собирается: заметки, задание, вебхук и событие Пачки', async () => {
  await build(dir, { skipCheck: true, log: () => {} });
  const fns = json(dir, 'functions.json');
  expect(fns['notes.send'].kind).toBe('job');
  expect(fns['hooks.incoming']).toMatchObject({ kind: 'webhook', webhook: { body: { required: ['owner', 'text'] } } });
  expect(fns['hooks.incoming'].webhook).toMatchObject({ signature: { header: 'X-Signature', secret: 'INCOMING_SECRET' } });
  expect(fns['bot.onMessage']).toMatchObject({ kind: 'pachcaEvent', event: 'message.new', pachca: { bot: ['messages:create'] }, calls: ['hooks.addFromHook'] });
  expect(json(dir, 'manifest.json')).toMatchObject({ db: true });
});
