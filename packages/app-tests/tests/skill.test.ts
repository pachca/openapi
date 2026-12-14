import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_DIR } from '@pachca/app-sdk/build';
import { expect, test } from 'vitest';
import { app } from './apps.js';

// Скиллы pachca-apps и pachca-apps-design дают агенту готовые блоки экрана. Они взяты из примеров компонентов (docs-components), готовых приложений
// и заготовки, которые проходят check и build, и не должны с ними разойтись.
const skills = fileURLToPath(new URL('../../../plugins/pachca/skills', import.meta.url));
const ui = fileURLToPath(new URL('../../app-react/src/ui', import.meta.url));
const files = ['pachca-apps', 'pachca-apps-design'].flatMap((name) => [
  join(name, 'SKILL.md'),
  ...readdirSync(join(skills, name, 'references')).map((f) => join(name, 'references', f)),
]);
const text = (file: string) => readFileSync(join(skills, file), 'utf8');
const SCREENS = 'pachca-apps-design/references/screens.md';
const LOOK = 'pachca-apps-design/references/look.md';
const RECORD = 'pachca-apps-design/references/record.md';
const flat = (code: string) => code.split('\n').map((line) => line.trim()).join('\n').trim();
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    ['_generated', 'dist', 'node_modules'].includes(e.name) ? [] : e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []
  );

const ready = (JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { dir: string }[]).map((e) => app(e.dir));
const code = [app('docs-components'), ...ready, TEMPLATE_DIR].flatMap(sources).map((f) => flat(readFileSync(f, 'utf8')));
const blocks = [SCREENS, RECORD].flatMap((file) => [...text(file).matchAll(/```tsx\n([\s\S]*?)```/g)].map((m) => flat(m[1]!)));
/** Текст без блоков кода: в нём имена стоят в `…`. */
const prose = (file: string) => text(file).replace(/```[\s\S]*?```/g, '');

test('блоки screens.md и record.md это код примеров компонентов, готовых приложений и заготовки', () => {
  expect(blocks.length).toBeGreaterThan(5);
  for (const block of blocks) expect(code.some((c) => c.includes(block)), block.slice(0, 80)).toBe(true);
});

test('компоненты, которые называет скилл, есть в @pachca/app-react/ui', () => {
  const exported = new Set(
    [...readFileSync(join(ui, 'index.ts'), 'utf8').matchAll(/export \{([^}]*)\}/g)].flatMap((m) => m[1]!.split(',').map((name) => name.replace(/^\s*type\s+/, '').trim()))
  );
  // Имена из кода примеров и заготовки (роутер, хуки, экраны) тоже настоящие.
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

test('скилл pachca-apps-design называет все компоненты', () => {
  const values = [...readFileSync(join(ui, 'index.ts'), 'utf8').matchAll(/export \{([^}]*)\}/g)].flatMap((m) =>
    m[1]!.split(',').map((name) => name.trim()).filter((name) => !name.startsWith('type '))
  );
  expect(values.length).toBeGreaterThan(60);
  for (const name of values) expect(prose('pachca-apps-design/SKILL.md'), name).toContain(`\`${name}\``);
});

test('переменные своего стиля есть в стилях компонентов', () => {
  const css = readdirSync(join(ui, 'css')).map((f) => readFileSync(join(ui, 'css', f), 'utf8')).join('\n');
  // Место кнопок Пачки в углу ставит не CSS, а internal/hostControls.ts из параметра controls.
  const host = readFileSync(join(ui, 'internal/hostControls.ts'), 'utf8');
  const controls = [...(host.match(/const NAMES = \[([^\]]*)\]/)?.[1] ?? '').matchAll(/"([a-z]+)"/g)].map((m) => `--pachca-controls-${m[1]}`);
  expect(controls).toHaveLength(4);
  const named = files.flatMap((file) => [...text(file).matchAll(/--pachca-[a-z-]*[a-z]/g)].map((m) => m[0]));
  expect(named).toContain('--pachca-radius-button');
  expect(named).toContain('--pachca-controls-width');
  for (const name of named) expect(css.includes(`${name}:`) || controls.includes(name), name).toBe(true);
});

test('строка подключения стилей в look.md та же, что в заготовке', () => {
  const first = readFileSync(join(TEMPLATE_DIR, 'src/styles.css'), 'utf8').split('\n')[0]!;
  expect(first).toBe('@import "@pachca/app-react/ui.css";');
  expect(text(LOOK)).toContain(first);
  expect(text('pachca-apps/references/existing-app.md')).toContain(first);
});

test('screens.md и look.md не называют классов вёрстки без компонентов', () => {
  for (const file of [SCREENS, LOOK]) {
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
