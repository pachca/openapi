#!/usr/bin/env node
//
// Copies the screen blocks of packages/app-tests/apps/docs-components/src/blocks
// into dist/blocks/<Name>.tsx and writes dist/blocks/README.md, the list of them
// with what each one is. An agent that builds an app reads them in
// node_modules/@pachca/app-react/dist/blocks next to the declarations of the
// components, so the blocks always match the installed components.
//
// The blocks are compiled and built by the tests of packages/app-tests and their
// code is what the «Блоки экрана» page of the docs shows. Every edit to one of
// them changes what @pachca/app-react ships: the apps product in
// scripts/lib/products.mjs and the inputs of @pachca/app-react#build in
// turbo.json name the same folder.
//
// Usage (the package build runs it last): node scripts/copy-blocks.mjs

import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = fileURLToPath(new URL('..', import.meta.url));
const src = path.join(pkg, '..', 'app-tests', 'apps', 'docs-components', 'src', 'blocks');
const out = path.join(pkg, 'dist', 'blocks');
const at = 'packages/app-tests/apps/docs-components/src/blocks';

const problems = [];
const fail = (msg) => problems.push(msg);

// The order and the titles live in index.ts, the list the examples app draws.
const listed = [...readFileSync(path.join(src, 'index.ts'), 'utf8').matchAll(/^ {2}(\w+): \{ title: "([^"]+)"/gm)].map(([, name, title]) => ({ name, title }));
if (listed.length === 0) fail(`${at}/index.ts: no blocks in BLOCKS`);

const files = readdirSync(src)
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => f.slice(0, -4));
for (const name of files) if (!listed.some((b) => b.name === name)) fail(`${at}/${name}.tsx: not in BLOCKS of index.ts, so no one sees it`);

/** The comment of the block's own function: what it is and how it behaves. */
function about(name, code) {
  const found = new RegExp(`/\\*\\*((?:(?!\\*/)[\\s\\S])*)\\*/\\s*export function ${name}\\(`).exec(code);
  if (!found) return undefined;
  return found[1]
    .split('\n')
    .map((line) => line.replace(/^\s*\*?\s?/, '').trim())
    .filter(Boolean)
    .join(' ');
}

const rows = [];
for (const { name, title } of listed) {
  if (!files.includes(name)) {
    fail(`${at}/index.ts: ${name} is listed, but there is no ${name}.tsx`);
    continue;
  }
  const code = readFileSync(path.join(src, `${name}.tsx`), 'utf8');
  const text = about(name, code);
  if (!text) fail(`${at}/${name}.tsx: no /** comment */ right above «export function ${name}(», the list of blocks takes it`);
  // A block is copied into an app as it is: nothing of this app but its generated api.
  for (const [, from] of code.matchAll(/from "(\.[^"]*)"/g)) if (from !== '../../_generated/api') fail(`${at}/${name}.tsx: imports ${from}, a block is one file that stands alone`);
  rows.push({ name, title, text });
}

if (problems.length) {
  console.error(`copy-blocks: the blocks cannot ship in @pachca/app-react:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const { name } of rows) copyFileSync(path.join(src, `${name}.tsx`), path.join(out, `${name}.tsx`));

const readme = `# Блоки экрана

Целые части экрана приложения Пачки, собранные из компонентов \`@pachca/app-react/ui\`. Скопируйте нужный файл в
\`src/screens\` своего приложения, дайте ему своё имя и поставьте на место примеров вверху файла ответ своей функции
(\`useQuery\`, у длинного списка \`usePaginatedQuery\`). Если блок уже зовёт функции примера (\`api.tickets.page\`), поставьте
на их место свои. Свойства компонентов описаны рядом, в \`../ui/<Имя>.d.ts\`. Те же блоки с картинками и функциями списка и
таблицы: https://dev.pachca.com/guides/apps/blocks.md

${rows.map(({ name, title, text }) => `## ${title}\n\n\`${name}.tsx\`. ${text}`).join('\n\n')}
`;
writeFileSync(path.join(out, 'README.md'), readme);
console.error(`copy-blocks: ${rows.length} blocks → dist/blocks`);
