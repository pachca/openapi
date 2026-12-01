import { build, check } from '@pachca/app-sdk/build';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { copy, patch } from './apps.js';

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
  ['модуль Node в функции', TASKS, 'import { AppError', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { AppError', 'server/tasks.ts: импорт node:fs недоступен на платформе'],
  ['встроенный модуль Node без node:', TASKS, 'import { AppError', 'import { join } from "path";\nexport const leak = () => join;\nimport { AppError', 'server/tasks.ts: импорт path недоступен на платформе'],
];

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

  test.concurrent.each(cases)('%s', async (name, file, from, to, message) => {
    const dir = copy('tasks', `check-${cases.findIndex((c) => c[0] === name)}`);
    patch(dir, file, from, to);
    const r = await check(dir);
    expect(r.ok).toBe(false);
    if (message) expect(r.problems.join('\n')).toContain(message);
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

  test('модуль Node даже без check', async () => {
    const dir = copy('tasks', 'build-node');
    patch(dir, TASKS, 'import { AppError', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { AppError');
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow('импорт node:fs недоступен');
  });
});
