import { artifact, build, check, sources } from '@pachca/app-sdk/build';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { copy, json, patch, tmp } from './apps.js';

const svg = (w: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}"/>\n`;

function add(dir: string, files: Record<string, string | Buffer>): void {
  for (const [f, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
}

// Файл и то, как он попадает в сборку. Ни одного из них нет среди модулей бандла или его читает не бандлер.
const own: Record<string, string | Buffer> = {
  'src/lib/types.ts': 'import type { Nested } from "./nested";\n\nexport interface Size {\n  readonly half: Nested;\n}\n',
  'src/lib/nested.ts': 'export type Nested = number;\n',
  'src/lib/consts.ts': 'export const half = 2;\n',
  'src/lib/enums.ts': 'export enum Mode {\n  Fast = 1,\n}\n',
  'src/lib/unused.ts': 'export const unused = () => document.title;\n',
  'src/assets.d.ts': 'declare module "*.weird" {\n  const text: string;\n  export default text;\n}\n',
  'server/lib/types.ts': 'export interface Row {\n  readonly id: number;\n}\n',
  'server/lib/unused.ts': 'export const unused = 1;\n',
  'lib/tables.ts': 'export const BY = "by";\n',
  'lib/fields.mjs': 'export const DONE = "done";\n',
  'lib/about.ts': 'export const about = "Список задач на SDK";\n',
  'src/css/base.css': '@import url("./deep.css");\n.base { background: url("../img/base.svg"); }\n',
  'src/css/deep.css': '.deep { color: blue; }\n',
  'src/css/m.module.css': '.m { composes: other from "./other.module.css"; }\n',
  'src/css/other.module.css': '.other { color: red; }\n',
  'src/img/base.svg': svg(1),
  'src/img/small.svg': svg(2),
  'src/img/inline.svg': svg(3),
  'src/img/html.svg': svg(4),
  'src/img/icon.svg': svg(5),
  'src/img/code.svg': svg(6),
  'src/img/url.svg': svg(7),
  'src/img/big.png': Buffer.alloc(9000, 1),
  'src/img/worker.png': Buffer.alloc(9000, 2),
  'src/fonts/one.woff2': 'шрифт\n',
  'src/workers/count.ts': 'import { start } from "./dep";\nimport { STEP } from "./step";\nimport type { Message } from "./message";\n\nconst m: Message = { value: start() + STEP };\npostMessage([m, new URL("../img/worker.png", import.meta.url).href]);\n',
  'src/workers/dep.ts': 'export const start = () => Math.random();\n',
  'src/workers/step.ts': 'export const STEP = 5;\n',
  'src/workers/message.ts': 'export interface Message {\n  readonly value: number;\n}\n',
  'src/workers/query.ts': 'import { next } from "./next";\n\npostMessage(next());\n',
  'src/workers/next.ts': 'export const next = () => Math.random() + 1;\n',
  'src/data.json': '{ "title": "Задачи" }\n',
  'postcss.config.mjs': 'import { mark } from "./build/mark.mjs";\n\nexport default { plugins: [mark] };\n',
  'build/mark.mjs': 'export const mark = { postcssPlugin: "mark", Declaration(d) { if (d.value === "blue") d.value = "navy"; } };\n',
  'public/robots.txt': 'User-agent: *\n',
  'src/css/page.css': 'body { margin: 1px; }\n',
  'vendor/chart/dist/chart.js': 'export const chart = () => document.body;\n',
  'server/lib/rates.json': '{ "usd": 90 }\n',
};

const foreign: Record<string, string> = {
  '.env': 'VITE_STAND=one\nTOKEN=secret\n',
  '.env.production': 'VITE_STAND=two\n',
  '.env.local': 'TOKEN=secret\n',
  'src/keys.local': 'secret\n',
  'public/.env': 'TOKEN=secret\n',
  'public/keys.local': 'secret\n',
  '.npmrc': '//registry/:_authToken=secret\n',
  '.pachca-app.json': '{"production":{"id":"a","version":1}}\n',
  '.pachca-app.stand.json': '{}\n',
  'deploy.pem': 'key\n',
  'notes.md': 'заметки\n',
  'scripts/seed.ts': 'export {};\n',
  'src/draft.ts': 'export const draft = 1;\n',
  'src/img/draft.svg': svg(8),
  'server/tasks.test.ts': 'export {};\n',
};

describe('исходники версии', () => {
  const dir = tmp('sources-all');
  let files: Record<string, string>;

  afterAll(() => void vi.unstubAllEnvs());
  beforeAll(async () => {
    vi.stubEnv('NODE_ENV', 'production'); // иначе Vite кладёт в код пути файлов, и папки дали бы разный код
    copy('tasks', 'sources-all');
    add(dir, own);
    add(dir, foreign);
    add(tmp('sources-outside'), { 'secret.ts': 'export const secret = 1;\n', 'pub/a.txt': 'secret\n' });
    symlinkSync(join(tmp('sources-outside'), 'secret.ts'), join(dir, 'src/linked.ts'));
    symlinkSync(join(tmp('sources-outside'), 'pub'), join(dir, 'public/linked'));
    rmSync(join(dir, 'public/.env'));
    patch(dir, 'schema.ts', 'import { defineSchema', '// @ts-ignore\nimport { DONE } from "./lib/fields.mjs";\nimport { BY } from "./lib/tables";\nimport { defineSchema');
    patch(dir, 'schema.ts', '.index("by_owner"', '.index(`${BY}_${DONE}` as "by_done", ["done"]).index("by_owner"');
    writeFileSync(join(dir, 'browser.ts'), 'import { defineBrowser } from "@pachca/app-sdk";\nimport { about } from "./lib/about";\n\nexport default defineBrowser({ hosts: about ? ["cdn.example.com"] : [] });\n');
    patch(dir, 'server/tasks.ts', 'import { AppError', 'import type { Row } from "./lib/types";\nimport { unused } from "./lib/unused";\nimport rates from "./lib/rates.json";\nexport const usd = rates.usd;\nexport const row: Row = { id: 1 };\nvoid unused;\nimport { AppError');
    patch(dir, 'index.html', '<title>', '<link rel="icon" href="/src/img/icon.svg" />\n    <style>@import "./src/css/page.css";</style>\n    <title>');
    patch(dir, 'index.html', '<div id="root">', '<img src="./src/img/html.svg" alt="" />\n    <div id="root">');
    writeFileSync(
      join(dir, 'src/styles.css'),
      '@import "./css/base.css";\n@font-face { font-family: one; src: url("./fonts/one.woff2"); }\n.a { background: url(./img/small.svg); }\n' +
        '.b { background: url("img/big.png"); }\n.c { background: url("./img/inline.svg?inline"); }\n'
    );
    patch(
      dir,
      'src/main.tsx',
      'import "./styles.css";',
      `import "./styles.css";
import styles from "./css/m.module.css";
import code from "./img/code.svg";
import data from "./data.json";
import { half } from "./lib/consts";
import { Mode } from "./lib/enums";
import type { Size } from "./lib/types";
import { unused } from "./lib/unused";
import Query from "./workers/query?worker";
// @ts-ignore
import { chart } from "../vendor/chart/dist/chart.js";

const size: Size = { half };
const count = new Worker(new URL("./workers/count.ts", import.meta.url), { type: "module" });
document.title = [size.half, styles.m, code, data.title, Mode.Fast, new URL("./img/url.svg", import.meta.url).href].join();
count.onmessage = new Query().onmessage = (e) => console.log(e.data);
void (() => unused);
chart();`
    );
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
    files = sources(dir);
  });

  test.each(Object.keys(own))('есть %s', (f) => {
    expect(Object.keys(files)).toContain(f);
    expect(Buffer.from(files[f]!, 'base64')).toEqual(readFileSync(join(dir, f)));
  });

  test.each([...Object.keys(foreign), 'src/linked.ts', 'public/linked/a.txt'])('нет %s', (f) => {
    expect(Object.keys(files)).not.toContain(f);
  });

  test('лишнего нет: только код приложения, добавленные файлы и файлы проекта', () => {
    const known = new Set([...Object.keys(own), 'browser.ts', 'schema.ts', 'index.html', 'server/tasks.ts']);
    expect(Object.keys(files).filter((f) => !known.has(f) && !f.startsWith('src/')).sort()).toEqual([]);
    expect(json(dir, 'sources.json')).toEqual(Object.keys(files).sort());
  });

  test('карты исходников: у воркеров пути тоже от папки приложения', () => {
    const maps = Object.values(artifact(dir).maps ?? {}).map((m) => JSON.parse(Buffer.from(m, 'base64').toString()) as { sources: string[] });
    const paths = maps.flatMap((m) => m.sources);
    expect(paths).toEqual(expect.arrayContaining(['src/main.tsx', 'src/workers/count.ts', 'src/workers/dep.ts', 'src/workers/query.ts', 'src/workers/next.ts']));
    expect(paths.filter((f) => !/^(src|vendor|node_modules)\//.test(f))).toEqual([]);
  });

  test('pull: из исходников собирается то же приложение', async () => {
    const pulled = tmp('sources-pulled');
    rmSync(pulled, { recursive: true, force: true });
    add(pulled, Object.fromEntries(Object.entries(files).map(([f, b64]) => [f, Buffer.from(b64, 'base64')])));
    writeFileSync(join(pulled, '.env.production'), 'VITE_STAND=two\n');
    expect(await check(pulled)).toEqual({ ok: true, problems: [] });
    await build(pulled, { skipCheck: true, log: () => {} });
    const { static: files1, code: _, ...a } = artifact(dir);
    const { static: files2, code: __, ...b } = artifact(pulled);
    delete files1['linked/a.txt'];
    delete files1['keys.local'];
    expect(b).toEqual(a);
    expect(Object.keys(files2)).toEqual(Object.keys(files1));
    expect(files2).toEqual(files1);
    expect(sources(pulled)).toEqual(files);
  });
});

test('исходники: папка по символической ссылке', async () => {
  const real = copy('tasks', 'sources-real');
  const link = tmp('sources-link');
  rmSync(link, { force: true, recursive: true });
  symlinkSync(real, link);
  await build(link, { skipCheck: true, log: () => {} });
  expect(Object.keys(sources(link))).toEqual(expect.arrayContaining(['schema.ts', 'server/tasks.ts', 'src/main.tsx', 'src/screens/Tasks.tsx', 'src/styles.css']));
});

test('исходники: плагин PostCSS называет зависимостями всю папку, в исходники идут только стили и то, что назвал стиль', async () => {
  const dir = copy('tasks', 'sources-tailwind');
  add(dir, {
    'notes.md': 'заметки\n',
    'keys.json': '{"token":"secret"}\n',
    'theme.config.mjs': 'import { accent } from "./theme/accent.mjs";\n\nexport default { accent };\n',
    'theme/accent.mjs': 'export const accent = "red";\n',
    'postcss.config.cjs':
      'const { readdirSync } = require("node:fs");\nconst scan = { postcssPlugin: "scan", Once(root, { result }) {\n' +
      '  for (const f of readdirSync(__dirname)) result.messages.push({ type: "dependency", plugin: "scan", file: `${__dirname}/${f}`, parent: result.opts.from });\n' +
      '}, AtRule: { config: (rule) => void rule.remove() } };\nmodule.exports = { plugins: [scan] };\n',
  });
  patch(dir, 'src/styles.css', '', '@config "../theme.config.mjs";\n');
  await build(dir, { skipCheck: true, log: () => {} });
  const files = Object.keys(sources(dir));
  expect(files).toEqual(expect.arrayContaining(['postcss.config.cjs', 'theme.config.mjs', 'theme/accent.mjs', 'src/styles.css']));
  expect(files.filter((f) => ['notes.md', 'keys.json'].includes(f))).toEqual([]);
});

const built = async (dir: string) => {
  const warnings: string[] = [];
  await build(dir, { skipCheck: true, log: (m) => void warnings.push(m) });
  return { files: Object.keys(sources(dir)), warnings: warnings.filter((w) => w.includes('pull')) };
};

test('исходники: картинка и шрифт в data: URI', async () => {
  const dir = copy('tasks', 'sources-data-uri');
  const data = Buffer.alloc(5000, 7).toString('base64');
  patch(dir, 'src/styles.css', '', `.a { background: url(data:image/png;base64,${data}); }\n@font-face { font-family: one; src: url("data:font/woff2;base64,${data}"); }\n.b { background: url(//cdn.example.com/a.png); }\n`);
  const { files, warnings } = await built(dir);
  expect(files).toContain('src/styles.css');
  expect(warnings).toEqual([]);
});

test('исходники: стили с ?raw это текст, сборку они не роняют', async () => {
  const dir = copy('tasks', 'sources-raw');
  add(dir, {
    'src/a.less': '@c: red;\n',
    'src/b.sss': '.b\n  color: red\n',
    'src/c.css': '.c { color: red;\n',
    'src/d.css': '@import "./missing.css";\n',
    'src/e.scss': '$c: red;\n',
  });
  const names = ['a.less', 'b.sss', 'c.css', 'd.css', 'e.scss'];
  patch(dir, 'src/main.tsx', 'import "./styles.css";', `import "./styles.css";\n${names.map((f, i) => `import t${i} from "./${f}?raw";`).join('\n')}\ndocument.title = [${names.map((_, i) => `t${i}`)}].join();`);
  expect((await built(dir)).files).toEqual(expect.arrayContaining(names.map((f) => `src/${f}`)));
});

test('исходники: закомментированный <style> и <style> внутри блока данных', async () => {
  const dir = copy('tasks', 'sources-html-comment');
  add(dir, { 'src/real.css': 'body { margin: 1px; }\n' });
  patch(
    dir,
    'index.html',
    '<title>',
    '<!-- <style> @import "./missing.css"; </style> --><!--[if IE]><style>@import "ie.css";</style><![endif]-->\n' +
      '    <script type="application/json">{"html":"<style>@import \'./none.css\';</style>"}</script>\n    <style>@import "./src/real.css";</style>\n    <title>'
  );
  expect((await built(dir)).files).toContain('src/real.css');
});

test('исходники: файл, названный в CSS просто строкой или в комментарии, не попадает', async () => {
  const dir = copy('tasks', 'sources-css-strings');
  const foreign = ['keys/service.json', 'notes/private.txt', 'src/keys.txt', 'notes/old.png'];
  add(dir, Object.fromEntries(foreign.map((f) => [f, 'secret\n'])));
  add(dir, { 'theme.config.mjs': 'export default {};\n', 'src/tw.css': '.tw { color: red; }\n', 'src/img/in.svg': svg(1) });
  add(dir, {
    'postcss.config.mjs': 'const drop = (rule) => void rule.remove();\nexport default { plugins: [{ postcssPlugin: "tw", AtRule: { config: drop, reference: drop, source: drop } }] };\n',
  });
  patch(
    dir,
    'src/styles.css',
    '',
    '@source not "../keys/service.json";\n@source "../lib/*.ts";\n/* источник: "../notes/private.txt", url(../notes/old.png) */\n' +
      '.k::before { content:"./keys.txt"; }\n@config "../theme.config.mjs";\n@reference "./tw.css";\n.i { background: url("./img/in.svg?inline"); }\n'
  );
  const { files } = await built(dir);
  expect(files).toEqual(expect.arrayContaining(['theme.config.mjs', 'src/tw.css', 'src/img/in.svg']));
  expect(files.filter((f) => foreign.includes(f))).toEqual([]);
});

test('исходники: из *.d.ts только те, что видны коду, без чужих сборок', async () => {
  const dir = copy('tasks', 'sources-dts');
  const kept = {
    'types/globals.d.ts': 'declare const STAND: string;\n',
    'env.d.ts': '/// <reference types="vite/client" />\n',
    'shared/ambient.d.ts': 'import type { Size } from "./size";\n\ndeclare global {\n  interface Window {\n    size?: Size;\n  }\n}\n',
    'shared/size.d.ts': 'export type Size = number;\n',
    'src/lib/api.d.ts': 'export interface Api {\n  readonly id: number;\n}\n',
  };
  const dropped = {
    'vendor/dist/big.d.ts': `declare const big: "${'x'.repeat(6 << 20)}";\n`,
    'vendor/lib/unused.d.ts': 'export declare const unused: string;\n',
    'copy/_generated/window.d.ts': 'import type {} from "@pachca/app-sdk";\n',
    'vendor/node_modules/a/index.d.ts': 'declare const a: string;\n',
  };
  add(dir, { ...kept, ...dropped });
  patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\nimport type { Api } from "./lib/api";\nconst api: Api = { id: 1 };\ndocument.title = String(api.id);');
  const { files } = await built(dir);
  expect(files).toEqual(expect.arrayContaining(Object.keys(kept)));
  expect(files.filter((f) => f in dropped)).toEqual([]);
});

test('исходники: папка на .local в графе сборки остаётся, личные файлы нет', async () => {
  const dir = copy('tasks', 'sources-dot-local');
  add(dir, { 'server/lib/config.local/host.ts': 'export const HOST = "api.example.com";\n', 'public/keys.local': 'secret\n', 'src/text.local': 'текст\n', 'src/keys.local': 'secret\n' });
  patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\nimport text from "./text.local?raw";\ndocument.title = text;');
  patch(dir, 'server/tasks.ts', 'import { AppError', 'import { HOST } from "./lib/config.local/host";\nexport const host = HOST;\nimport { AppError');
  const { files } = await built(dir);
  expect(files).toEqual(expect.arrayContaining(['server/lib/config.local/host.ts', 'src/text.local']));
  expect(files.filter((f) => f.endsWith('/keys.local'))).toEqual([]);
});

test('исходники: картинки с ?inline из кода и index.html', async () => {
  const dir = copy('tasks', 'sources-inline');
  add(dir, { 'src/img/e.svg': svg(1), 'src/img/im.svg': svg(2), 'src/img/w.svg': svg(3) });
  patch(dir, 'index.html', '<div id="root">', '<img src="/src/img/im.svg?inline" alt="" /><img src="src/img/w.svg?inline" alt="" />\n    <div id="root">');
  patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\ndocument.title = new URL("./img/e.svg?inline", import.meta.url).href;');
  expect((await built(dir)).files).toEqual(expect.arrayContaining(['src/img/e.svg', 'src/img/im.svg', 'src/img/w.svg']));
});

test('исходники: файл вне папки и за символической ссылкой, сборка предупреждает', async () => {
  const dir = copy('tasks', 'sources-links');
  add(tmp('sources-links-out'), { 'ext.ts': 'export const ext = 1;\n', 'server.ts': 'export const out = 1;\n', 'a.txt': 'a\n' });
  add(dir, { 'src/real.ts': 'export const real = 1;\n', 'public/robots.txt': 'User-agent: *\n' });
  symlinkSync(join(dir, 'src/real.ts'), join(dir, 'src/link.ts'));
  symlinkSync(join(dir, 'AGENTS.md'), join(dir, 'CLAUDE.md'));
  symlinkSync(join(tmp('sources-links-out'), 'a.txt'), join(dir, 'public/a.txt'));
  patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\nimport { real } from "./link";\n// @ts-ignore\nimport { ext } from "../../sources-links-out/ext";\ndocument.title = String(real + ext);');
  patch(dir, 'server/tasks.ts', 'import { AppError', '// @ts-ignore\nimport { out } from "../../sources-links-out/server";\nexport const half = out;\nimport { AppError');
  const { warnings } = await built(dir);
  const link = 'символическая ссылка, в исходники версии она не попадёт, и pull её не вернёт';
  const outside = 'вошёл в сборку, но лежит вне папки приложения, pull его не вернёт';
  expect(warnings.sort()).toEqual([
    `../sources-links-out/ext.ts: ${outside}`,
    `../sources-links-out/server.ts: ${outside}`,
    `public/a.txt: ${link}`,
    `src/link.ts: ${link}`,
  ]);
  expect((await built(copy('tasks', 'sources-no-links'))).warnings).toEqual([]);
});

test('исходники: больше 1000 файлов платформа не примет', async () => {
  const dir = copy('tasks', 'sources-many');
  add(dir, Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`src/f/${i}.ts`, 'export {};\n'])));
  add(dir, { 'dist/sources.json': JSON.stringify(Array.from({ length: 1001 }, (_, i) => `src/f/${i}.ts`)) });
  expect(() => sources(dir)).toThrow('исходников больше 1000 файлов');
});
