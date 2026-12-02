import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_DIR } from '@pachca/app-sdk/build';
import { expect, test } from 'vitest';
import { app } from './apps.js';

// Скилл pachca-apps даёт агенту готовые экраны. Они взяты из docs-screens, который проходит check и build, и не должны с ним разойтись.
const skill = fileURLToPath(new URL('../../../plugins/pachca/skills/pachca-apps', import.meta.url));
const ui = fileURLToPath(new URL('../../app-react/src/ui', import.meta.url));
const files = ['SKILL.md', ...readdirSync(join(skill, 'references')).map((f) => join('references', f))];
const text = (file: string) => readFileSync(join(skill, file), 'utf8');
const flat = (code: string) => code.split('\n').map((line) => line.trim()).join('\n').trim();
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    ['_generated', 'dist', 'node_modules'].includes(e.name) ? [] : e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []
  );

const code = sources(app('docs-screens')).map((f) => flat(readFileSync(f, 'utf8')));
const blocks = [...text('references/screens.md').matchAll(/```tsx\n([\s\S]*?)```/g)].map((m) => flat(m[1]!));
/** Текст без блоков кода: в нём имена стоят в `…`. */
const prose = (file: string) => text(file).replace(/```[\s\S]*?```/g, '');

test('блоки screens.md это код docs-screens', () => {
  expect(blocks.length).toBeGreaterThan(5);
  for (const block of blocks) expect(code.some((c) => c.includes(block)), block.slice(0, 80)).toBe(true);
});

test('компоненты, которые называет скилл, есть в @pachca/app-react/ui', () => {
  const exported = new Set(
    [...readFileSync(join(ui, 'index.ts'), 'utf8').matchAll(/export \{([^}]*)\}/g)].flatMap((m) => m[1]!.split(',').map((name) => name.replace(/^\s*type\s+/, '').trim()))
  );
  // Имена из кода docs-screens (роутер, хуки, экраны) тоже настоящие.
  const known = new Set(code.flatMap((c) => c.match(/\b[A-Za-z]\w*\b/g) ?? []));
  for (const file of files) {
    for (const [, span] of prose(file).matchAll(/`([^`\n]+)`/g)) {
      if (/^[\w@.-]+\//.test(span!)) continue; // путь к файлу, а не компонент
      for (const [, name] of span!.matchAll(/(?:^|<)([A-Z][a-z][A-Za-z]*)(?![\w.])/g)) {
        expect(exported.has(name!) || known.has(name!), `${file}: ${name}`).toBe(true);
      }
    }
  }
});

test('список компонентов в screens.md полный', () => {
  const values = [...readFileSync(join(ui, 'index.ts'), 'utf8').matchAll(/export \{([^}]*)\}/g)].flatMap((m) =>
    m[1]!.split(',').map((name) => name.trim()).filter((name) => !name.startsWith('type '))
  );
  expect(values.length).toBeGreaterThan(60);
  for (const name of values) expect(prose('references/screens.md'), name).toContain(`\`${name}\``);
});

test('переменные своего стиля есть в стилях компонентов', () => {
  const css = readdirSync(join(ui, 'css')).map((f) => readFileSync(join(ui, 'css', f), 'utf8')).join('\n');
  const named = files.flatMap((file) => [...text(file).matchAll(/--pachca-[a-z-]*[a-z]/g)].map((m) => m[0]));
  expect(named).toContain('--pachca-radius-button');
  // Входы цвета пространства пишет платформа, компоненты их только читают с запасным значением
  for (const name of named) expect(css.includes(`${name}:`) || (name.startsWith('--pachca-space-') && css.includes(`var(${name},`)), name).toBe(true);
});

test('строка подключения стилей в look.md та же, что в заготовке', () => {
  const first = readFileSync(join(TEMPLATE_DIR, 'src/styles.css'), 'utf8').split('\n')[0]!;
  expect(first).toBe('@import "@pachca/app-react/ui.css";');
  expect(text('references/look.md')).toContain(first);
  expect(text('references/existing-app.md')).toContain(first);
});

test('screens.md и look.md не называют классов вёрстки без компонентов', () => {
  for (const file of ['references/screens.md', 'references/look.md']) {
    expect(text(file), file).not.toMatch(/className=|src\/ui\/|\.(bar|btn|chip|panel)\b/);
  }
});

test('приложения, которые называет скилл, есть в репозитории', () => {
  for (const file of files) for (const [name] of text(file).matchAll(/\bdocs-[a-z]+\b/g)) expect(existsSync(app(name)), `${file}: ${name}`).toBe(true);
});

test('примеры, которые скилл, доки и AGENTS.md заготовки берут через --from, есть в create-app', () => {
  const list = new Set((JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { name: string }[]).map((e) => e.name));
  const docs = fileURLToPath(new URL('../../../apps/docs/content', import.meta.url));
  const tree = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tree(join(dir, e.name)) : /\.mdx?$/.test(e.name) ? [join(dir, e.name)] : []));
  const texts = [
    ...files.map((f) => [f, text(f)] as const),
    ...[join(docs, 'guides/apps'), join(docs, 'prompts')].filter(existsSync).flatMap(tree).map((f) => [f, readFileSync(f, 'utf8')] as const),
    ['template/AGENTS.md', readFileSync(join(TEMPLATE_DIR, 'AGENTS.md'), 'utf8')] as const,
  ];
  for (const [file, body] of texts)
    for (const [, name] of body.matchAll(/--from[ =]([a-z][\w-]*)/g)) expect(list.has(name!.replace(/^docs-/, '')), `${file}: --from ${name}`).toBe(true);
});
