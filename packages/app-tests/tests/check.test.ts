import { build, check } from '@pachca/app-sdk/build';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { copy, json, patch } from './apps.js';

const TASKS = 'server/tasks.ts';
const SCREEN = 'src/screens/Tasks.tsx';
const JOBS = 'src/screens/Jobs.tsx';
const jobsWarning = expect.stringContaining('tasks.jobs: чтение _scheduled');

const cases: [string, string, string, string, string?][] = [
  ['неверный тип аргумента', SCREEN, 'await add({ text, image: upload?.value });', 'await add({ text: 42, image: upload?.value });'],
  ['лишнее поле документа', TASKS, 'owner: ctx.actor.id, note: args.note', 'owner: ctx.actor.id, nope: 1'],
  ['запись в query', TASKS, 'const tasks = await ctx.db.query("tasks")', 'await ctx.db.insert("tasks", { text: "x", done: false, owner: "a" }); const tasks = await ctx.db.query("tasks")'],
  ['несуществующая функция', SCREEN, 'api.tasks.toggle', 'api.tasks.missing'],
  ['несуществующий индекс', TASKS, '"by_owner", (q)', '"by_nothing", (q)'],
  ['eq по полю вне индекса', TASKS, '(q) => q.eq("owner", ctx.actor?.id ?? "")).collect()', '(q) => q.eq("text", "a")).collect()'],
  ['action пишет в базу', TASKS, 'handler: (ctx) => ok({ id: ctx.actor?.id ?? null, app: ctx.app })', 'handler: (ctx) => ctx.db.insert("tasks", { text: "x", done: false, owner: "a" })'],
  ['useJob принимает только задание', JOBS, 'useJob(api.tasks.sendJob)', 'useJob(api.tasks.add)'],
  ['аргументы задания типизированы', JOBS, 'send.start({ text, mode, ms: 1500 })', 'send.start({ text, mode, ms: "долго" })'],
  ['результат не по returns', TASKS, 'return ok(!task.done);', 'return ok("yes");'],
  ['число вместо id таблицы', TASKS, 'await ctx.db.get("tasks", args.id)', 'await ctx.db.get("tasks", 5)'],
  ['v.file() принимает только uuid файла', SCREEN, 'await add({ text, image: upload?.value });', 'await add({ text, image: "x" });'],
  ['generateUploadUrl нет у запроса', TASKS, 'const rows = [];', 'await ctx.files.generateUploadUrl({ filename: "a", size: 1, contentType: "a/b" }); const rows = [];'],
  ['eq сверх полей индекса', TASKS, '(q) => q.eq("owner", ctx.actor?.id ?? "")).collect()', '(q) => q.eq("owner", "a").eq("owner", "b")).collect()'],
  ['DOM в функции', TASKS, 'return ok({ total: tasks.length,', 'localStorage.setItem("n", "1"); return ok({ total: tasks.length,'],
  ['window.pachca в функции', TASKS, 'return ok({ total: tasks.length,', 'void pachca.files; return ok({ total: tasks.length,'],
  ['неизвестный скоуп', TASKS, 'docs: "Задача из сообщения в чате",', 'docs: "Задача из сообщения в чате",\n  pachca: { bot: ["messages:nope"] },', 'tasks.onMessage: pachca.bot: скоупа messages:nope нет в API Пачки'],
  ['скоуп, который приложениям не выдаётся', TASKS, 'docs: "Задача из сообщения в чате",', 'docs: "Задача из сообщения в чате",\n  pachca: { bot: ["apps:write"] },', 'скоуп apps:write не выдаётся приложениям'],
  ['голая * в browser.ts', 'browser.ts', '', 'import { defineBrowser } from "@pachca/app-sdk";\n\nexport default defineBrowser({ hosts: ["*"] });\n', 'голая * открыла бы любой хост'],
  ['вебхук без проверки запроса', TASKS, '  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },\n  allow: ["127.0.0.1", "10.0.0.0/8"],', '', 'tasks.orders: нужна проверка запроса, signature (подпись) или allow (список адресов)'],
  ['любой адрес без подписи', TASKS, '  signature: { from: "custom", secret: "ORDERS_SECRET", header: "X-Signature", value: "{hex}" },\n  allow: ["127.0.0.1", "10.0.0.0/8"],', '  allow: ["0.0.0.0/0"],', 'tasks.orders: allow «0.0.0.0/0» разрешает любой адрес'],
  ['два обработчика одного события', TASKS, 'export const onMessage =', 'export const onMessage2 = pachcaEvent({ docs: "Ещё", match: { event: "message.new", addressing: "none" }, handler: () => {} });\nexport const onMessage =', 'message.new'],
  ['хост fetch со схемой', TASKS, 'docs: "Кто вызвал и какое приложение",', 'docs: "Кто вызвал и какое приложение",\n  fetch: ["https://api.example.com"],', 'tasks.whoami: fetch: "https://api.example.com": нужен точный хост'],
  ['имя секрета подключения', TASKS, 'export const whoami = action({\n  docs: "Кто вызвал и какое приложение",', 'import { connection } from "@pachca/app-sdk/server";\nconst crmApi = connection({ host: "api.example.com", secret: "api_key", header: "X-Key" });\nexport const whoami = action({\n  docs: "Кто вызвал и какое приложение",\n  fetch: [crmApi],', 'secret это имя секрета'],
  ['хост у коннектора и подключения', TASKS, 'export const whoami = action({\n  docs: "Кто вызвал и какое приложение",', 'import { connection, connector } from "@pachca/app-sdk/server";\nconst crmApi = connection({ host: "sentry.example.com", secret: "API_KEY", header: "X-Key" });\nconst sentry = connector({ name: "sentry", hosts: ["sentry.example.com"] });\nexport const whoami = action({\n  docs: "Кто вызвал и какое приложение",\n  fetch: [crmApi, sentry],', 'коннектор sentry: хост «sentry.example.com» уже у подключения'],
  ['имя коннектора не по маске', TASKS, 'export const whoami = action({\n  docs: "Кто вызвал и какое приложение",', 'import { connector } from "@pachca/app-sdk/server";\nconst sentry = connector({ name: "Sentry", hosts: ["sentry.example.com"] });\nexport const whoami = action({\n  docs: "Кто вызвал и какое приложение",\n  fetch: [sentry],', 'коннектор Sentry: имя это строчные латинские буквы'],
  ['коннектор с тем же именем и другими хостами', TASKS, 'export const whoami = action({\n  docs: "Кто вызвал и какое приложение",', 'import { connector } from "@pachca/app-sdk/server";\nconst a = connector({ name: "sentry", hosts: ["sentry.example.com"] });\nconst b = connector({ name: "sentry", hosts: ["other.example.com"] });\nexport const whoami = action({\n  docs: "Кто вызвал и какое приложение",\n  fetch: [a, b],', 'tasks.whoami: коннектор sentry объявлен дважды по-разному'],
  ['хосты коннектора не литералом', TASKS, 'export const whoami = action({\n  docs: "Кто вызвал и какое приложение",', 'import { connector } from "@pachca/app-sdk/server";\nconst host = "sentry.example.com";\nconst sentry = connector({ name: "sentry", hosts: [host] });\nexport const whoami = action({\n  docs: "Кто вызвал и какое приложение",\n  fetch: [sentry],', 'connector({...}) только литералами'],
  ['функции нет в calls', TASKS, 'calls: [internal.tasks.markReminded],', 'calls: [internal.tasks.markReminded, "tasks.nope" as never],', 'tasks.remindViaAction: calls: функции tasks.nope нет'],
  ['задание не из schedules.bot', TASKS, 'schedules: { bot: [internal.tasks.markReminded, internal.tasks.remindViaAction] },', 'schedules: { bot: [internal.tasks.markReminded] },'],
  ['по расписанию не задание', TASKS, 'schedules: { bot: [internal.tasks.markReminded, internal.tasks.remindViaAction] },', 'schedules: { bot: [internal.tasks.addFromHook as never] },', 'tasks.remind: schedules.bot: tasks.addFromHook'],
  ['задание без type', TASKS, '  docs: "Напоминание через действие",\n  type: "action",', '  docs: "Напоминание через действие",', 'tasks.remindViaAction: заданию нужен type'],
  ['таблицы нет в db', TASKS, 'docs: "Отмечает задачу сделанной или снимает отметку",\n  callers: { ui: true },\n  db: { write: ["tasks"] },', 'docs: "Отмечает задачу сделанной или снимает отметку",\n  callers: { ui: true },'],
  ['без docs', TASKS, '  docs: "Кто вызвал и какое приложение",\n', '', 'tasks.whoami: нужен docs'],
  ['открытая функция без callers', TASKS, 'docs: "Кто вызвал и какое приложение",\n  callers: { ui: true },', 'docs: "Кто вызвал и какое приложение",', 'tasks.whoami: открытой функции нужен callers'],
  ['опечатка в объявлении', TASKS, 'docs: "Кто вызвал и какое приложение",', 'docs: "Кто вызвал и какое приложение",\n  fetc: ["api.example.com"],'],
  ['ctx деструктурирован', TASKS, 'handler: (ctx) => ok({ id: ctx.actor?.id ?? null, app: ctx.app })', 'handler: ({ actor, app }) => ok({ id: actor?.id ?? null, app })', 'ctx берите целиком'],
  ['модуль Node в функции', TASKS, 'import { ok, err', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { ok, err', 'server/tasks.ts: импорт node:fs недоступен на платформе'],
  ['встроенный модуль Node без node:', TASKS, 'import { ok, err', 'import { join } from "path";\nexport const leak = () => join;\nimport { ok, err', 'server/tasks.ts: импорт path недоступен на платформе'],
];

// Платформа такую версию примет, поэтому это предупреждения: check проходит
const warned: [string, string, string, string, string][] = [
  ['лишняя таблица в объявлении', TASKS, 'db: { read: ["_scheduled"] },', 'db: { read: ["_scheduled", "tasks"] },', 'tasks.jobs: db.read tasks объявлено, но не используется'],
  ['коннектор не берёт ни одна функция', TASKS, 'import { ok, err', 'import { connector } from "@pachca/app-sdk/server";\nexport const jira = connector({ name: "jira", hosts: ["jira.example.com"] });\nimport { ok, err', 'tasks.jira: коннектор не берёт ни одна функция (fetch)'],
  ['глобальный fetch в функции', TASKS, 'return ok({ total: tasks.length,', 'void fetch("https://api.example.com");\n    return ok({ total: tasks.length,', 'глобальный fetch на платформе не работает, ходите в сеть через ctx.fetch'],
  ['глобальный fetch через globalThis', TASKS, 'return ok({ total: tasks.length,', 'void globalThis.fetch?.("https://api.example.com");\n    return ok({ total: tasks.length,', 'глобальный fetch на платформе не работает'],
];

const checked = async (dir: string) => {
  const warnings: string[] = [];
  const r = await check(dir, { log: (m) => void warnings.push(m) });
  return { ...r, warnings };
};

describe('check', () => {
  test('чистое приложение проходит', async () => {
    // Копия: build.test собирает apps/tasks на месте параллельно, а check тоже пишет в _generated
    const { warnings, ...result } = await checked(copy('tasks', 'check-clean'));
    expect(result).toEqual({ ok: true, problems: [] });
    expect(warnings).toEqual([jobsWarning]);
  });

  test('job с коннектором по расписанию от бота: check отклоняет', async () => {
    const dir = copy('tasks', 'check-scheduled-connector');
    writeFileSync(
      join(dir, 'server/more.ts'),
      `import { connector } from "@pachca/app-sdk/server";
import { job, mutation } from "../_generated/server";
const tracker = connector({ name: "tracker", hosts: ["tracker.example.com"] });
export const issues = job({ docs: "Задачи", type: "action", callers: { ui: true }, fetch: [tracker], args: {}, handler: async (ctx): Promise<number> => (await ctx.fetch("https://tracker.example.com/issues")).status });
export const plan = mutation({ docs: "Позже", callers: { ui: true }, schedules: { bot: ["more.issues"] }, args: {}, handler: async (ctx) => ctx.schedules.create({ name: "Задачи", as: "bot", delay: 0, handler: "more.issues", args: {} }) });
`
    );
    const result = await checked(dir);
    expect(result.ok).toBe(false);
    expect(result.problems).toContain(
      'server/more.ts:5: more.plan: schedules.bot: more.issues (server/more.ts:4): работает с правами сотрудника (коннектор tracker), бот её не запустит. Запускайте от сотрудника (schedules.user и as: "user") или перейдите в задании на права бота'
    );
  });

  test('отказ называет файл и строку каждого звена, причину и что исправить', async () => {
    const dir = copy('tasks', 'check-places');
    writeFileSync(
      join(dir, 'server/reports.ts'),
      `import { cron, v, ok } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation } from "../_generated/server";

export const nightly = cron({
  name: "Отчёт", as: "bot", args: {}, cron: "0 9 * *",
  handler: "reports.build",
});
export const build = job({
  docs: "Собирает отчёт", type: "action", args: {}, returns: v.null(),
  handler: async (ctx) => ctx.job.next("load", {}),
  steps: {
    load: {
      docs: "Загружает", type: "action", args: {},
      calls: [internal.reports.chats],
      handler: async (ctx) => ctx.job.call(internal.reports.chats, {}),
    },
    save: { docs: "Сохраняет", type: "mutation", args: {}, handler: async () => ok() },
  },
});
export const chats = job({
  docs: "Читает чаты", type: "action", args: {}, returns: v.null(),
  pachca: {
    user: ["chats:read"],
  },
  handler: (ctx) => ctx.pachca.user.chats.listChats().map(() => null),
});
export const later = mutation({
  docs: "Позже", callers: { ui: true }, args: {},
  schedules: {
    bot: [
      internal.reports.build as never,
    ],
  },
  handler: async () => ok(),
});
`
    );
    const { problems, warnings } = await checked(dir);
    const chain = 'reports.build, шаг load (server/reports.ts:15) → reports.chats (server/reports.ts:24): работает с правами сотрудника (pachca.user), бот её не запустит.';
    expect(problems).toEqual([
      'server/reports.ts:6: crons.nightly: cron: нужны пять полей в UTC: минута, час, день месяца, месяц и день недели',
      `server/reports.ts:7: crons.nightly: ${chain} Перейдите в задании на права бота или создавайте личное расписание из действия сотрудника: ctx.schedules.create`,
      `server/reports.ts:32: reports.later: schedules.bot: ${chain} Запускайте от сотрудника (schedules.user и as: "user") или перейдите в задании на права бота`,
    ]);
    expect(warnings).toHaveLength(3);
    expect(warnings).toEqual(expect.arrayContaining([
      jobsWarning,
      'server/reports.ts:18: reports.build: шаг save недостижим от входа: на него нет перехода. Верните ctx.job.next("save", …) или уберите шаг из steps',
      'server/reports.ts:32: reports.later: schedules.bot reports.build объявлено, но не используется: уберите из объявления',
    ]));
  });

  test('свой tsconfig.json не ослабляет проверку типов', async () => {
    const dir = copy('tasks', 'check-own-tsconfig');
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: false, noCheck: true }, files: [] }));
    patch(dir, SCREEN, 'await add({ text, image: upload?.value });', 'await add({ text: 42, image: upload?.value });');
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

  // Проверки сборки по объявлениям: хосты как их сравнивают типы и обёртка, подключение явно, у аудитории одно имя
  const reference = async (name: string, edit: (dir: string) => void) => {
    const dir = copy('reference', name);
    edit(dir);
    return (await check(dir)).problems.join('\n');
  };
  test('хост fetch заглавными', async () => {
    const p = await reference('check-host-case', (d) => patch(d, 'server/items.ts', 'fetch: [api],', 'fetch: [api, "Mail.example.com"],'));
    expect(p).toContain('хост "Mail.example.com" пишите строчными без пробелов: "mail.example.com"');
  });
  test('функция без args', async () => {
    const p = await reference('check-no-args', (d) =>
      writeFileSync(join(d, 'server/more.ts'), 'import { query } from "../_generated/server";\nexport const one = query({ docs: "Один", callers: { ui: true }, handler: () => 1 });\n')
    );
    expect(p).toContain('more.one: нет args: опишите аргументы через v, а функции без аргументов напишите args: {}');
    expect(p).not.toContain('Cannot convert');
  });
  test('хост подключения заглавными', async () => {
    const p = await reference('check-conn-host-case', (d) => patch(d, 'server/items.ts', 'connection({ host: "api.example.com"', 'connection({ host: "API.example.com"'));
    // Тип подключения уже не пускает заглавные; сборка без типов (skipCheck) отклоняет то же
    expect(p).toMatch(/подключение: хост "API.example.com" пишите строчными|TS2345/);
  });
  test('хост подключения строкой в fetch', async () => {
    const p = await reference('check-conn-as-string', (d) => patch(d, 'server/items.ts', 'fetch: [api],', 'fetch: ["api.example.com"],'));
    expect(p).toContain('fetch: "api.example.com" это хост подключения: укажите само подключение');
  });
  test('хост коннектора строкой в fetch', async () => {
    const p = await reference('check-connector-as-string', (d) => patch(d, 'server/items.ts', 'fetch: [api],', 'fetch: ["tracker.example.com"],'));
    expect(p).toContain('fetch: "tracker.example.com" это хост коннектора: укажите сам коннектор');
  });
  // Сборка отклоняет то же, что типы: `as never` в fetch их обходит
  test.each([
    ['webhook', 'webhook({ docs: "Фон", allow: ["10.0.0.0/8"], fetch: [tracker as never], handler: () => 1 })', 'у вебхука нет сотрудника, работайте от бота'],
    ['pachcaEvent', 'pachcaEvent({ docs: "Фон", match: { event: "message.new", addressing: "none" }, fetch: [tracker as never], handler: () => 1 })', 'событие может быть не обращено к приложению, и сотрудника у него нет'],
  ])('коннектор у %s', async (kind, def, reason) => {
    const p = await reference(`check-connector-${kind}`, (d) =>
      writeFileSync(
        join(d, 'server/more.ts'),
        `import { connector } from "@pachca/app-sdk/server";\nimport { ${kind} } from "../_generated/server";\nconst tracker = connector({ name: "more", hosts: ["more.example.com"] });\nexport const back = ${def};\n`
      )
    );
    expect(p).toContain(`more.back: fetch: коннектор more: ${reason}`);
  });
  test('аудитория под двумя именами', async () => {
    const p = await reference('check-audience-alias', (d) =>
      patch(d, 'server/items.ts', 'Кто добавляет пункты в списки" });', 'Кто добавляет пункты в списки" });\nexport const writers = editors;')
    );
    expect(p).toMatch(/аудитория уже экспортирована как (editors|writers)/);
  });
  test('одно имя аудитории в двух модулях', async () => {
    const p = await reference('check-audience-twice', (d) =>
      writeFileSync(
        join(d, 'server/more.ts'),
        'import { audience } from "@pachca/app-sdk/server";\nimport { query } from "../_generated/server";\nexport const editors = audience({ name: "Другие", docs: "Другие" });\nexport const one = query({ docs: "Один", callers: { ui: true }, audiences: [editors], args: {}, handler: () => 1 });\n'
      )
    );
    expect(p).toContain('аудитория editors уже объявлена в другом модуле');
  });
  test('в audiences не аудитория', async () => {
    const p = await reference('check-audience-value', (d) => patch(d, 'server/items.ts', 'audiences: [editors],', 'audiences: [api],'));
    expect(p).toMatch(/api не аудитория|audiences это список аудиторий/);
  });

  test('приложение без browser.ts и подключений', async () => {
    const dir = copy('reference', 'check-bare');
    rmSync(join(dir, 'browser.ts'));
    writeFileSync(join(dir, 'server/items.ts'), 'import { query } from "../_generated/server"; import { ok } from "@pachca/app-sdk/server";\n\nexport const one = query({ docs: "Один", callers: { ui: true }, args: {}, handler: () => ok(1) });\n');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
    expect(json(dir, 'app.json')).not.toHaveProperty('connections');
    expect(json(dir, 'app.json')).not.toHaveProperty('connectors');
    expect(json(dir, 'app.json')).not.toHaveProperty('browser');
    expect(json(dir, 'app.json')).not.toHaveProperty('audiences');
  });

  test('обработчик возвращает any: после ошибки tsc пояснение с файлом и строкой', async () => {
    const dir = copy('reference', 'check-returns-any');
    writeFileSync(join(dir, 'server/raw.ts'), 'import { query } from "../_generated/server";\n\nexport const raw = query({\n  docs: "Сырые данные",\n  args: {},\n  handler: async () => JSON.parse("1"),\n});\n');
    const { ok, problems } = await check(dir);
    expect(ok).toBe(false);
    expect(problems.some((p) => p.includes('returns is required: the handler returns any or unknown, see npx pachca-app check')), problems.join('\n')).toBe(true);
    expect(problems).toContain('server/raw.ts:3: функция возвращает any или unknown: верните значение через ok(…) и опишите его в returns: v.… (например returns: v.array(doc(schema, "tasks")))');
  });

  test('обработчик вернул не Result: пояснение называет его строку, а не returns', async () => {
    const dir = copy('reference', 'check-plain-result');
    writeFileSync(
      join(dir, 'server/raw.ts'),
      `import { ok, v } from "@pachca/app-sdk/server";
import { job, query } from "../_generated/server";
export const number = query({ docs: "x", args: {}, handler: async () => 1 });
export const nothing = query({ docs: "x", args: {}, handler: async () => {} });
export const branch = query({ docs: "x", args: { a: v.boolean() }, handler: async (ctx, { a }) => { if (a) return ok(1); } });
export const described = query({ docs: "x", args: {}, returns: v.string(), handler: async () => "x" });
export const steps = job({
  docs: "x", type: "action", args: {}, returns: v.string(), handler: async (ctx) => ctx.job.next("save", {}),
  steps: { save: { docs: "x", type: "mutation", args: {}, handler: async () => "x" } },
});
`
    );
    const problems = (await check(dir)).problems.join('\n');
    expect([...problems.matchAll(/raw\.ts:(\d+): обработчик не во всех случаях возвращает Result: верните ok\(значение\) или err\(/g)].map((m) => m[1])).toEqual(['3', '4', '5', '6', '9']);
    expect(problems).not.toContain('returns');
  });

  test('прежние имена: сборка не прошла, а замена каждого названа с файлом и строкой', async () => {
    const dir = copy('reference', 'check-replaced');
    writeFileSync(
      join(dir, 'server/old.ts'),
      `import { AppError } from "@pachca/app-sdk/server";
import { internalQuery, internalMutation, internalAction, mutation, pachcaEvent } from "../_generated/server";
export const later = mutation({ docs: "x", args: {}, handler: async (ctx) => { await ctx.scheduler.runAfter(0, "old.send", {}); throw new AppError("Нет", { code: "no" }); } });
export const onMessage = pachcaEvent("message.new", { docs: "x", handler: async () => {} });
void [internalQuery, internalMutation, internalAction];
`
    );
    const problems = (await check(dir)).problems.join('\n');
    for (const text of [
      '1: AppError больше нет: ожидаемый отказ возвращают: return err({ code, message, status })',
      '2: internalQuery больше нет: пишите query без callers',
      '2: internalMutation больше нет: пишите mutation без callers',
      '2: internalAction больше нет: пишите внутренний job с type: "action"',
      '3: ctx.scheduler больше нет: пишите ctx.schedules.create({ name, as: "bot", delay,',
      '4: объявление pachcaEvent({...}) пишется объектом прямо в вызове: тип события пишут в match, pachcaEvent({ docs, match: { event: "message.new", addressing: ["direct", "mention", "none", "reply"] }, handler })',
    ]) expect(problems).toContain(`server/old.ts:${text}`);
  });

  test('manifest.ts остался: отказ с подсказкой, куда перенести', async () => {
    const dir = copy('reference', 'check-old-manifest');
    writeFileSync(join(dir, 'manifest.ts'), 'export default {};\n');
    const text = 'manifest.ts больше не читается';
    expect((await check(dir)).problems.join('\n')).toContain(text);
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow(text);
  });

  test.each(['tsx', 'mts', 'cts'])('функции в server/*.%s не исчезают молча', async (ext) => {
    const dir = copy('reference', `check-stray-${ext}`);
    writeFileSync(join(dir, `server/more.${ext}`), 'import { query } from "../_generated/server";\n\nexport const two = query({ docs: "x", callers: { ui: true }, args: {}, handler: () => 2 });\n');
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
    writeFileSync(join(dir, 'server/shared.mts'), 'import { query } from "../_generated/server"; import { ok } from "@pachca/app-sdk/server";\n\nexport const ping = query({ docs: "x", callers: { ui: true }, args: {}, handler: () => ok(1) });\n');
    writeFileSync(join(dir, 'server/api.ts'), '// @ts-ignore\nexport * from "./shared.mts";\n');
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
    expect(Object.keys(json(dir, 'app.json').functions)).toContain('api.ping');
    writeFileSync(join(dir, 'server/net.ts'), 'import { action } from "../_generated/server"; import { ok } from "@pachca/app-sdk/server";\n\nexport const one = action({ docs: "x", callers: { ui: true }, args: {}, handler: async () => ok((await fetch("https://a.example.com")).status) });\n');
    rmSync(`${dir}-link`, { force: true, recursive: true });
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

import { ok } from "@pachca/app-sdk/server";
type Fetch = (url: string) => Promise<{ text(): Promise<string> }>;
const load = (fetch: Fetch, url: string) => fetch(url).then((r) => r.text());
type Any = (url: string) => unknown;
const fallback = (url: string, f: Any = fetch as unknown as Any) => f(url);

export const one = action({ docs: "x", callers: { ui: true }, fetch: ["api.example.com"], args: {}, handler: async (ctx) => ctx.fetch("https://api.example.com").map((res) => res.headers.get("X-Total")) });
export const two = action({ docs: "x", callers: { ui: true }, args: {}, handler: async () => ok(await (load(async () => ({ text: async () => "" }), "https://api.example.com"))) });
export const has = action({ docs: "x", callers: { ui: true }, args: {}, handler: async () => ok(await (typeof fetch === "function" && typeof fetch !== "undefined" && typeof globalThis.fetch === "function")) });
export const given = action({ docs: "x", callers: { ui: true }, args: {}, handler: async () => ok(await (String(fallback("https://api.example.com", () => 1)))) });
export const inline = action({ docs: "x", callers: { ui: true }, args: {}, handler: async () => ok(await ((await fetch("data:text/plain;base64,aGk=")).status)) });
`
    );
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [jobsWarning] });
  });

  test('глобальный fetch: в предупреждении файл и строка', async () => {
    const dir = copy('reference', 'check-fetch-line');
    writeFileSync(join(dir, 'server/net.ts'), 'import { action } from "../_generated/server"; import { ok } from "@pachca/app-sdk/server";\n\ninterface Never {\n  a: 1;\n}\n\nexport const one = action({ docs: "x", callers: { ui: true },\n  args: {},\n  handler: async () => ok((await fetch("https://a.example.com")).status),\n});\n');
    expect((await checked(dir)).warnings).toEqual(['server/net.ts:9: глобальный fetch на платформе не работает, ходите в сеть через ctx.fetch']);
  });

  test.each([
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
    const dir = copy('docs-components', 'check-components');
    const text = 'компоненты подключены без стилей: добавьте первой строкой в src/styles.css @import "@pachca/app-react/ui.css";';
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
    patch(dir, 'src/styles.css', '@import "@pachca/app-react/ui.css";\n', '');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [text] });
    patch(dir, 'src/main.tsx', 'import "./styles.css";', 'import "@pachca/app-react/ui.css";\nimport "./styles.css";');
    expect(await checked(dir)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  test.each([
    ['browser.ts', 'export const x = 1;\n', 'browser.ts: нужен export default defineBrowser({ hosts: [...] })'],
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
    patch(dir, TASKS, 'import { ok, err', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { ok, err');
    expect((await check(dir)).problems.join('\n')).not.toMatch(/workerd/i);
  });

  test.concurrent.each(cases)('%s', async (name, file, from, to, message) => {
    const dir = copy('tasks', `check-${cases.findIndex((c) => c[0] === name)}`);
    if (from) patch(dir, file, from, to);
    else writeFileSync(join(dir, file), to);
    const r = await check(dir);
    expect(r.ok).toBe(false);
    if (message) expect(r.problems.join('\n')).toContain(message);
  });

  test.concurrent.each(warned)('предупреждение: %s', async (name, file, from, to, message) => {
    const dir = copy('tasks', `check-warned-${warned.findIndex((c) => c[0] === name)}`);
    patch(dir, file, from, to);
    const { warnings, ...r } = await checked(dir);
    expect(r).toEqual({ ok: true, problems: [] });
    expect(warnings).toHaveLength(2);
    expect(warnings).toEqual(expect.arrayContaining([jobsWarning, expect.stringContaining(message)]));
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

  // Пакет для Node под import, а версия для сред без Node под browser или workerd: так устроены, например, зависимости AI SDK
  test.each(['browser', 'worker', 'workerd'])('пакет с модулями Node и отдельной сборкой под %s собирается', async (condition) => {
    const dir = copy('tasks', `build-condition-${condition}`);
    const pkg = join(dir, 'node_modules', 'where-am-i');
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'where-am-i', type: 'module', exports: { '.': { [condition]: './web.js', import: './node.js' } } }));
    writeFileSync(join(pkg, 'web.js'), 'export const where = "без модулей Node";\n');
    writeFileSync(join(pkg, 'node.js'), 'import { homedir } from "os";\nexport const where = homedir();\n');
    patch(dir, TASKS, 'import { ok, err', '// @ts-ignore\nimport { where } from "where-am-i";\nexport const place = () => where;\nimport { ok, err');
    await build(dir, { skipCheck: true, log: () => {} });
    expect(readFileSync(join(dir, 'dist/app.js'), 'utf8')).toMatch(/без модулей Node|\\u0431\\u0435\\u0437/);
  });

  test('модуль Node даже без check', async () => {
    const dir = copy('tasks', 'build-node');
    patch(dir, TASKS, 'import { ok, err', 'import { readFileSync } from "node:fs";\nexport const leak = () => readFileSync;\nimport { ok, err');
    await expect(build(dir, { skipCheck: true, log: () => {} })).rejects.toThrow('импорт node:fs недоступен');
  });
});
