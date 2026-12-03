import { build, check } from '@pachca/app-sdk/build';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { copy, json, patch } from './apps.js';

const TASKS = 'server/tasks.ts';
const SCREEN = 'src/screens/Tasks.tsx';
const JOBS = 'src/screens/Jobs.tsx';

const cases: [string, string, string, string, string?][] = [
  ['неверный тип аргумента', SCREEN, 'await add({ text, image });', 'await add({ text: 42, image });'],
  ['лишнее поле документа', TASKS, 'owner: ctx.actor.id, note: args.note', 'owner: ctx.actor.id, nope: 1'],
  ['запись в query', TASKS, 'const tasks = await ctx.db.query("tasks")', 'await ctx.db.insert("tasks", { text: "x", done: false, owner: "a" }); const tasks = await ctx.db.query("tasks")'],
  ['несуществующая функция', SCREEN, 'api.tasks.toggle', 'api.tasks.missing'],
  ['несуществующий индекс', TASKS, '"by_owner", (q)', '"by_nothing", (q)'],
  ['eq по полю вне индекса', TASKS, '(q) => q.eq("owner", ctx.actor?.id ?? "")).collect()', '(q) => q.eq("text", "a")).collect()'],
  ['action пишет в базу', TASKS, 'handler: (ctx) => ({ id: ctx.actor?.id ?? null, app: ctx.app })', 'handler: (ctx) => ctx.db.insert("tasks", { text: "x", done: false, owner: "a" })'],
  ['useJob принимает только задание', JOBS, 'useJob(api.tasks.sendJob)', 'useJob(api.tasks.add)'],
  ['аргументы задания типизированы', JOBS, 'send.start({ text, mode, ms: 1500 })', 'send.start({ text, mode, ms: "долго" })'],
  ['результат не по returns', TASKS, 'return !task.done;', 'return "yes";'],
  ['число вместо id таблицы', TASKS, 'await ctx.db.get("tasks", args.id)', 'await ctx.db.get("tasks", 5)'],
  ['v.file() принимает только uuid файла', SCREEN, 'await add({ text, image });', 'await add({ text, image: "x" });'],
  ['generateUploadUrl нет у запроса', TASKS, 'return Promise.all(tasks.map(', 'await ctx.files.generateUploadUrl({ filename: "a", size: 1, contentType: "a/b" }); return Promise.all(tasks.map('],
  ['неизвестный скоуп', 'manifest.ts', 'pachca: { events:', 'pachca: { bot: ["messages:nope"], events:', 'скоупа messages:nope нет в API Пачки'],
  ['голая * в browser', 'manifest.ts', 'pachca: { events:', 'browser: ["*"], pachca: { events:', 'голая * открыла бы любой хост'],
  ['eq сверх полей индекса', TASKS, '(q) => q.eq("owner", ctx.actor?.id ?? "")).collect()', '(q) => q.eq("owner", "a").eq("owner", "b")).collect()'],
  ['DOM в функции', TASKS, 'return { total: tasks.length,', 'localStorage.setItem("n", "1"); return { total: tasks.length,'],
  ['window.pachca в функции', TASKS, 'return { total: tasks.length,', 'void pachca.files; return { total: tasks.length,'],
  ['скоуп, который приложениям не выдаётся', 'manifest.ts', 'pachca: { events:', 'pachca: { bot: ["apps:write"], events:', 'скоуп apps:write не выдаётся приложениям'],
  ['вебхук без функции', 'manifest.ts', 'webhooks: {', 'webhooks: {\n    lost: { allow: ["10.0.0.0/8"] },', 'webhooks.lost: нужна ровно одна функция webhook с именем lost (найдено 0)'],
  ['любой адрес без подписи', 'manifest.ts', 'webhooks: {', 'webhooks: {\n    open: { allow: ["0.0.0.0/0"] },', 'webhooks.open: allow «0.0.0.0/0» разрешает любой адрес'],
  ['событие без функции', 'manifest.ts', 'events: ["message.new"]', 'events: ["message.new", "button.click"]', 'нужна ровно одна функция pachcaEvent("button.click") (найдено 0)'],
  ['хост fetch со схемой', 'manifest.ts', 'pachca: { events:', 'fetch: ["https://api.example.com"],\n  pachca: { events:', 'манифест: fetch: "https://api.example.com": нужен точный хост'],
  ['имя секрета', 'manifest.ts', 'pachca: { events:', 'fetch: ["api.example.com"], secrets: { api_key: { host: "api.example.com", header: "X-Key" } },\n  pachca: { events:', 'манифест: secrets.api_key: имя это заглавная латиница'],
  ['модуль Node в функции', TASKS, 'import { AppError', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { AppError', 'server/tasks.ts: импорт node:fs недоступен на платформе'],
  ['встроенный модуль Node без node:', TASKS, 'import { AppError', 'import { join } from "path";\nexport const leak = () => join;\nimport { AppError', 'server/tasks.ts: импорт path недоступен на платформе'],
];

// Платформа такую версию примет, поэтому это предупреждения: check проходит
const warned: [string, string, string, string, string][] = [
  ['опечатка в поле манифеста', 'manifest.ts', 'pachca: { events:', 'fetc: ["api.example.com"],\n  pachca: { events:', 'манифест: поля fetc нет, платформа его не читает'],
  ['опечатка внутри pachca', 'manifest.ts', 'pachca: { events:', 'pachca: { usr: ["messages:read"], events:', 'манифест: поля pachca.usr нет'],
  ['опечатка в подключении', 'manifest.ts', 'pachca: { events:', 'fetch: ["a.example.com"], secrets: { KEY: { host: "a.example.com", header: "X-Key", prefx: "Bearer " } },\n  pachca: { events:', 'манифест: поля secrets.KEY.prefx нет'],
  ['опечатка в вебхуке', 'manifest.ts', 'orders: {', 'orders: {\n      ids: { json: "id" },', 'манифест: поля webhooks.orders.ids нет'],
  ['функция webhook без записи в манифесте', TASKS, 'export const orders =', 'export const lost = webhook({ handler: () => {} });\nexport const orders =', 'tasks.lost: обрабатывает вебхук «lost», которого нет в webhooks манифеста'],
  ['глобальный fetch в функции', TASKS, 'return { total: tasks.length,', 'void fetch("https://api.example.com");\n    return { total: tasks.length,', 'глобальный fetch на платформе не работает, ходите в сеть через ctx.fetch'],
  ['глобальный fetch через globalThis', TASKS, 'return { total: tasks.length,', 'void globalThis.fetch?.("https://api.example.com");\n    return { total: tasks.length,', 'глобальный fetch на платформе не работает'],
];

const checked = async (dir: string) => {
  const warnings: string[] = [];
  const r = await check(dir, { log: (m) => void warnings.push(m) });
  return { ...r, warnings };
};

describe('check', () => {
  test('чистое приложение проходит', async () => {
    // Копия: build.test собирает apps/tasks на месте параллельно, а check тоже пишет в _generated
    expect(await check(copy('tasks', 'check-clean'))).toEqual({ ok: true, problems: [] });
  });

  test('свой tsconfig.json не ослабляет проверку типов', async () => {
    const dir = copy('tasks', 'check-own-tsconfig');
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: false, noCheck: true }, files: [] }));
    patch(dir, SCREEN, 'await add({ text, image });', 'await add({ text: 42, image });');
    expect((await check(dir)).ok).toBe(false);
  });

  test('индекс принимает равенства по началу списка полей', async () => {
    const dir = copy('tasks', 'check-index-prefix');
    patch(dir, 'schema.ts', '.index("by_owner", ["owner"])', '.index("by_owner", ["owner"]).index("by_owner_done", ["owner", "done"])');
    patch(dir, TASKS, '.withIndex("by_owner", (q) => q.eq("owner", ctx.actor?.id ?? "")).collect()', '.withIndex("by_owner_done", (q) => q.eq("owner", "a").eq("done", true)).collect()');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    patch(dir, TASKS, 'q.eq("owner", "a").eq("done", true)', 'q.eq("done", true)');
    expect((await check(dir)).ok).toBe(false);
  });

  test('имя модуля функций не идентификатор', async () => {
    const dir = copy('tasks', 'check-module-name');
    writeFileSync(join(dir, 'server/my-items.ts'), 'export const x = 1;\n');
    const r = await check(dir);
    expect(r.problems.join('\n')).toContain('server/my-items.ts: имя модуля функций');
  });

  test('@pachca/app-react другой версии, чем @pachca/app-sdk', async () => {
    const dir = copy('tasks', 'check-pair');
    const react = join(dir, 'node_modules', '@pachca', 'app-react');
    mkdirSync(join(react, 'dist'), { recursive: true });
    writeFileSync(join(react, 'package.json'), JSON.stringify({ name: '@pachca/app-react', version: '2026.1.0', type: 'module', exports: { '.': './dist/index.js' } }));
    writeFileSync(join(react, 'dist', 'index.js'), '');
    const r = await check(dir);
    expect(r.problems.join('\n')).toContain('@pachca/app-react 2026.1.0 и @pachca/app-sdk 0.0.0 разных версий');
  });

  test.each([
    ['description', 'export default defineManifest({ description: "Отчёты" });'],
    ['fetch', 'export default defineManifest({ fetch: ["api.example.com"] });'],
    ['ничего', 'export default defineManifest({});'],
  ])('манифест без pachca: %s', async (name, code) => {
    const dir = copy('reference', `check-no-pachca-${name}`);
    writeFileSync(join(dir, 'manifest.ts'), `import { defineManifest } from "@pachca/app-sdk/server";\n\n${code}\n`);
    writeFileSync(join(dir, 'server/items.ts'), 'import { query } from "../_generated/server";\n\nexport const one = query({ args: {}, handler: () => 1 });\n');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
  });

  test('db: false при таблицах в схеме: check отказывает тем же текстом, что build', async () => {
    const dir = copy('reference', 'check-db-off');
    writeFileSync(join(dir, 'manifest.ts'), 'import { defineManifest } from "@pachca/app-sdk/server";\n\nexport default defineManifest({ db: false });\n');
    writeFileSync(join(dir, 'server/items.ts'), 'import { query } from "../_generated/server";\n\nexport const one = query({ args: {}, handler: () => 1 });\n');
    const text = 'манифест: db: false, но в schema.ts есть таблицы';
    expect((await check(dir)).problems).toContain(text);
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(text);
  });

  test.each(['tsx', 'mts', 'cts'])('функции в server/*.%s не исчезают молча', async (ext) => {
    const dir = copy('reference', `check-stray-${ext}`);
    writeFileSync(join(dir, `server/more.${ext}`), 'import { query } from "../_generated/server";\n\nexport const two = query({ args: {}, handler: () => 2 });\n');
    const text = `server/more.${ext}: функции собираются только из файлов .ts, переименуйте в server/more.ts`;
    expect((await check(dir)).problems).toContain(text);
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(text);
  });

  test('общий код сервера в .mts без функций остаётся', async () => {
    const dir = copy('reference', 'check-helper-mts');
    writeFileSync(join(dir, 'server/more.mts'), 'export const two = { kind: "job", title: "Отправка" };\n');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
  });

  test('функции из .mts, которые отдаёт модуль .ts, остаются', async () => {
    const dir = copy('reference', 'check-reexport-mts');
    writeFileSync(join(dir, 'server/shared.mts'), 'import { query } from "../_generated/server";\n\nexport const ping = query({ args: {}, handler: () => 1 });\n');
    writeFileSync(join(dir, 'server/api.ts'), '// @ts-ignore\nexport * from "./shared.mts";\n');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
    expect(Object.keys(json(dir, 'functions.json'))).toContain('api.ping');
    writeFileSync(join(dir, 'server/net.ts'), 'import { action } from "../_generated/server";\n\nexport const one = action({ args: {}, handler: async () => (await fetch("https://a.example.com")).status });\n');
    rmSync(`${dir}-link`, { force: true });
    symlinkSync(dir, `${dir}-link`);
    expect(await checked(`${dir}-link`)).toMatchObject({ ok: true, problems: [], warnings: [expect.stringContaining('server/net.ts:3')] });
  });

  test('посторонние скрипты в server/ не выполняются', async () => {
    const dir = copy('reference', 'check-foreign-scripts');
    const trace = join(dir, 'trace.txt');
    const script = `// @ts-nocheck\nimport { query } from "../_generated/server";\nimport { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(trace)}, "1");\nprocess.exit(0);\nvoid query;\n`;
    for (const f of ['seed.mts', 'seed.cts', 'seed.tsx', 'seed.spec.mts']) writeFileSync(join(dir, 'server', f), script);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
    try {
      expect(await check(dir)).toEqual({ ok: true, problems: [] });
      await build(dir, { skipCheck: true, log: () => {} });
      expect(exit).not.toHaveBeenCalled();
    } finally {
      exit.mockRestore();
    }
    expect(existsSync(trace)).toBe(false);
  });

  test('fetch из ctx, из параметра и typeof это не глобальный fetch', async () => {
    const dir = copy('tasks', 'check-ctx-fetch');
    writeFileSync(
      join(dir, 'server/net.ts'),
      `import { action } from "../_generated/server";

type Fetch = (url: string) => Promise<{ text(): Promise<string> }>;
const load = (fetch: Fetch, url: string) => fetch(url).then((r) => r.text());
type Any = (url: string) => unknown;
const fallback = (url: string, f: Any = fetch as unknown as Any) => f(url);

export const one = action({ args: {}, handler: async ({ fetch }) => (await fetch("https://api.example.com")).headers.get("X-Total") });
export const two = action({ args: {}, handler: (ctx) => load(ctx.fetch, "https://api.example.com") });
export const has = action({ args: {}, handler: () => typeof fetch === "function" && typeof fetch !== "undefined" && typeof globalThis.fetch === "function" });
export const given = action({ args: {}, handler: (ctx) => fallback("https://api.example.com", ctx.fetch) });
export const inline = action({ args: {}, handler: async () => (await fetch("data:text/plain;base64,aGk=")).status });
`
    );
    patch(dir, 'manifest.ts', 'pachca: { events:', 'fetch: ["api.example.com"],\n  pachca: { events:');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  test('глобальный fetch: в предупреждении файл и строка', async () => {
    const dir = copy('reference', 'check-fetch-line');
    writeFileSync(join(dir, 'server/net.ts'), 'import { action } from "../_generated/server";\n\ninterface Never {\n  a: 1;\n}\n\nexport const one = action({\n  args: {},\n  handler: async () => (await fetch("https://a.example.com")).status,\n});\n');
    expect((await checked(dir)).warnings).toEqual(['server/net.ts:9: глобальный fetch на платформе не работает, ходите в сеть через ctx.fetch']);
  });

  test.each([
    ['manifest.ts', 'в этой папке нет manifest.ts: запустите из папки приложения'],
    ['schema.ts', 'в этой папке нет schema.ts: он нужен и приложению без таблиц'],
  ])('без %s: понятный отказ, в папке ничего не создаётся', async (file, text) => {
    const dir = copy('reference', `check-no-${file}`);
    rmSync(join(dir, file));
    const r = await check(dir);
    expect(r.ok).toBe(false);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain(text);
    expect(existsSync(join(dir, '_generated'))).toBe(false);
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(text);
  });

  test.each([
    ['логотип.svg', 'в имени файла и папки можно только латиницу'],
    ['my logo.svg', 'в имени файла и папки можно только латиницу'],
    ['_redirects', 'имена на _ заняты платформой'],
    ['img/_big.png', 'имена на _ заняты платформой'],
    ['.DS_Store', 'имя с точки в начале платформа не принимает'],
  ])('имя файла в public: %s', async (name, why) => {
    const dir = copy('reference', `check-public-${name.replace(/[^a-z]/g, '-')}`);
    mkdirSync(join(dir, 'public/img'), { recursive: true });
    writeFileSync(join(dir, 'public', name), 'x\n');
    const text = `public/${name}: ${why}`;
    expect((await check(dir)).problems.join('\n')).toContain(text);
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(text);
  });

  test('inline-скрипт в public/index.html у приложения без фронта: предупреждение, версию платформа примет', async () => {
    const dir = copy('reference', 'check-public-inline');
    const text = 'public/index.html: inline-скрипт заблокирует CSP платформы, перенесите код в файл рядом и подключите его через src';
    writeFileSync(join(dir, 'public/index.html'), '<!doctype html><p>Бот</p><script>alert(1)</script>\n');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [text] });
    await build(dir, { skipCheck: true, log: () => {} });
    writeFileSync(join(dir, 'public/index.html'), '<!doctype html><p>Бот</p><!-- <script>alert(1)</script> --><script src="/a.js"></script><script type="application/json">{"a":1}</script>\n');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  test('компоненты без ui.css: предупреждение, версию платформа примет', async () => {
    const dir = copy('docs-quickstart', 'check-components');
    const text = 'компоненты подключены без стилей: добавьте первой строкой в src/styles.css @import "@pachca/app-react/ui.css";';
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
    patch(dir, 'src/styles.css', '@import "@pachca/app-react/ui.css";\n', '');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [text] });
    patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "@pachca/app-react/ui.css";\nimport "./styles.css";');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  test.each([
    ['manifest.ts', 'export const x = 1;\n', 'manifest.ts: нужен export default defineManifest({ … })'],
    ['schema.ts', 'export const x = 1;\n', 'schema.ts: нужен export default defineSchema({ … })'],
  ])('%s без export default: проблема, а не сбой', async (file, code, text) => {
    const dir = copy('reference', `check-default-${file}`);
    writeFileSync(join(dir, file), code);
    const r = await check(dir);
    expect(r.ok).toBe(false);
    expect(r.problems.join('\n')).toContain(text);
  });

  test('битая ссылка в public: проблема, а не сбой', async () => {
    const dir = copy('reference', 'check-public-broken');
    symlinkSync(join(dir, 'нет.txt'), join(dir, 'public/b.txt'));
    symlinkSync('loop.txt', join(dir, 'public/loop.txt'));
    expect((await check(dir)).problems).toEqual(['public/b.txt: символическая ссылка никуда не ведёт, исправьте или удалите её', 'public/loop.txt: символическая ссылка никуда не ведёт, исправьте или удалите её']);
  });

  test('отказ об импорте Node не называет движок', async () => {
    const dir = copy('tasks', 'check-node-text');
    patch(dir, TASKS, 'import { AppError', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { AppError');
    expect((await check(dir)).problems.join('\n')).not.toMatch(/workerd/i);
  });

  test.concurrent.each(cases)('%s', async (name, file, from, to, message) => {
    const dir = copy('tasks', `check-${cases.findIndex((c) => c[0] === name)}`);
    patch(dir, file, from, to);
    const r = await check(dir);
    expect(r.ok).toBe(false);
    if (message) expect(r.problems.join('\n')).toContain(message);
  });

  test.concurrent.each(warned)('предупреждение: %s', async (name, file, from, to, message) => {
    const dir = copy('tasks', `check-warned-${warned.findIndex((c) => c[0] === name)}`);
    patch(dir, file, from, to);
    const { warnings, ...r } = await checked(dir);
    expect(r).toEqual({ ok: true, problems: [] });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(message);
  });
});

describe('build отказывает', () => {
  test('без index.html', async () => {
    const dir = copy('tasks', 'no-index');
    rmSync(join(dir, 'index.html'));
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow('нужен index.html');
  });

  test('inline-скрипт в index.html', async () => {
    const dir = copy('tasks', 'inline-script');
    patch(dir, 'index.html', '<div id="root"></div>', '<div id="root"></div><script>alert(1)</script>');
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow('inline-скрипт заблокирует CSP');
  });

  test('имя картинки фронта, которое платформа не примет', async () => {
    const dir = copy('tasks', 'build-asset-name');
    writeFileSync(join(dir, 'src/логотип.png'), Buffer.alloc(5000, 1));
    patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "./styles.css";\ndocument.title = new URL("./логотип.png", import.meta.url).href;');
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(/assets\/логотип-.*: в имени файла и папки можно только латиницу.*Переименуйте исходный файл/);
  });

  test('модуль Node даже без check', async () => {
    const dir = copy('tasks', 'build-node');
    patch(dir, TASKS, 'import { AppError', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { AppError');
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow('импорт node:fs недоступен');
  });
});
