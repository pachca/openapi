// Вызов другого приложения целиком: собранный pachca-app, настоящий CLI Пачки, API Пачки понарошку.
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { copy, json, patch, tmp } from './apps.js';
import { REPORTS, reportsContract } from './reports.js';
import { fakeApi, TOKEN, type FakeApi } from './fakeapi.js';
import limits from '@pachca/app-sdk/contract/limits.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve('@pachca/app-sdk/package.json')), 'dist', 'cli', 'bin.js');
const pachcaCli = join(dirname(require.resolve('@pachca/cli/package.json')), 'bin', 'run.js');
const [binDir, home, noCli, pulled] = [tmp('calls-bin'), tmp('calls-home'), tmp('calls-no-cli'), tmp('calls-pulled')];
const STAGING = 'p7r2k9x4m1ab';
const BOT = 91234;

let api: FakeApi;
let dir: string;

type Run = { code: number; stdout: string; stderr: string };
function run(args: string[], opts: { cwd?: string; cli?: boolean; preload?: string } = {}): Promise<Run> {
  const env = {
    ...(opts.preload && { NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(opts.preload)}` }),
    PATH: `${opts.cli === false ? noCli : binDir}:/usr/bin:/bin`, HOME: home, XDG_CONFIG_HOME: home,
    PACHCA_API_URL: api.url, PACHCA_SKIP_NEW_VERSION_CHECK: '1', NO_COLOR: '1',
  };
  return new Promise((done) => {
    const child = execFile(process.execPath, [bin, ...args], { cwd: opts.cwd ?? dir, env, maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }),
    );
    child.stdin!.end();
  });
}

let contract: Awaited<ReturnType<typeof reportsContract>>;
const liveFunctions = () => structuredClone(contract);
const reports = () => api.apps.get(REPORTS)!;
const paths = () => api.requests.map((r) => `${r.method} ${r.path}`);
const uploads = () => api.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/versions') && !r.body!.preview);

beforeAll(async () => {
  contract = await reportsContract('calls-reports-contract');
  api = await fakeApi();
  for (const d of [binDir, home, noCli, pulled]) rmSync(d, { recursive: true, force: true });
  for (const d of [binDir, noCli, join(home, 'pachca')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, 'pachca', 'config.toml'), `active_profile = "admin"\n\n[profiles.admin]\ntype = "user"\ntoken = "${TOKEN}"\nuser = "Админ"\n`);
  writeFileSync(join(binDir, 'pachca'), `#!/bin/sh\nexec "${process.execPath}" "${pachcaCli}" "$@"\n`);
  chmodSync(join(binDir, 'pachca'), 0o755);
  dir = copy('docs-app-calls', 'calls-app');
});
beforeEach(() => {
  api.limits = undefined;
  api.apps.delete(STAGING);
  api.apps.set(REPORTS, {
    id: REPORTS, name: 'Отчёты', icon: null, listed: true, version: 4, files: {}, declared: [], secrets: new Set(), bot_id: 555,
    functions: liveFunctions(), access: { rules: [{ roles: ['admin'] }] }, audiences: [],
  });
  api.requests.length = 0;
});
afterAll(() => api.close());

describe('сборка и проверка', () => {
  test('build получает контракт по id из apps.ts и записывает его в app.json', async () => {
    const r = await run(['build']);
    expect(r.code).toBe(0);
    const app = json(dir, 'app.json') as { apps: Record<string, { id: string; functions: Record<string, { returns?: unknown }> }>; functions: Record<string, { apps?: unknown; returns?: unknown }> };
    expect(app.apps.reports!.id).toBe(REPORTS);
    expect(Object.keys(app.apps.reports!.functions)).toEqual(['sales.month', 'sales.refresh']);
    expect(app.apps.reports!.functions['sales.refresh']!.returns).toEqual(app.functions['loads.refresh']!.returns);
    expect(app.functions['summary.month']!.apps).toEqual({ reports: { user: ['sales.month'] } });
    expect(app.functions['loads.refresh']!.apps).toEqual({ reports: { bot: ['sales.refresh'] } });
    expect(paths()).toEqual([`GET /apps/${REPORTS}/contract`]);
    expect((await run(['build'])).code).toBe(0);
    expect(paths()).toEqual(Array(2).fill(`GET /apps/${REPORTS}/contract`));
  });

  test('check сверяет контракт одним запросом', async () => {
    const r = await run(['check']);
    expect(r.stderr).not.toContain('контракт из кеша');
    expect(r.stderr).toContain('приложение ещё не создано. Не сверено: лимиты пространства (взяты значения по умолчанию)');
    expect(r.code).toBe(0);
    expect(paths()).toEqual([`GET /apps/${REPORTS}/contract`]);
  });

  test('кеш работает только для того же режима и id, ответивший поставщик всегда приоритетнее кеша', async () => {
    const cwd = copy('docs-app-calls', 'calls-offline');
    reports().functions = 'unreachable';
    const cold = await run(['build'], { cwd });
    expect(cold.code).toBe(3);
    expect(cold.stderr).toContain('нет контракта в кеше');
    reports().functions = liveFunctions();
    expect((await run(['check'], { cwd })).code).toBe(0);
    reports().functions = 'unreachable';
    const offline = await run(['build'], { cwd });
    expect(offline.code).toBe(0);
    expect(offline.stderr).toContain('контракт из кеша');
    expect((await run(['check', '--mode', 'staging'], { cwd })).code).toBe(3);
    const ship = await run(['ship', '--name', 'Планёрка'], { cwd });
    expect(ship.code).toBe(8);
    expect(ship.stderr).toContain('для публикации нужно проверить контракт онлайн');
    expect(api.requests.some(r => r.method === 'POST')).toBe(false);
    reports().functions = 'down';
    expect((await run(['check'], { cwd })).code).toBe(8);
    const reportsSnapshot = reports();
    api.apps.delete(REPORTS);
    expect((await run(['check'], { cwd })).code).not.toBe(0);
    patch(cwd, 'apps.ts', REPORTS, STAGING);
    api.apps.set(STAGING, { ...reportsSnapshot, id: STAGING, functions: 'unreachable' });
    expect((await run(['check'], { cwd })).code).toBe(3);
  });

  test('новый обязательный аргумент виден при check после успешной сборки', async () => {
    expect((await run(['build'])).code).toBe(0);
    const live = liveFunctions();
    const month = live.find(f => f.fn === 'sales.month')!;
    month.args.properties = { month: { type: 'string' }, team: { type: 'string' } };
    month.args.required.push('team');
    reports().functions = live;
    const changed = await run(['check']);
    expect(changed.stderr).toContain('team');
    expect(changed.code).toBe(3);
    const preview = await run(['preview', '--shots']);
    expect(preview.code).toBe(3);
    expect(preview.stderr).toContain('team');
    expect(paths()).toEqual(Array(3).fill(`GET /apps/${REPORTS}/contract`));
  });

  test('некорректный id в apps.ts останавливает check и build до запросов', async () => {
    const cwd = copy('docs-app-calls', 'calls-invalid');
    patch(cwd, 'apps.ts', REPORTS, 'wrong');
    for (const command of ['check', 'build']) {
      const r = await run([command], { cwd });
      expect(r.stderr).toContain('apps.ts');
      expect(r.code).toBe(3);
    }
    expect(api.requests).toEqual([]);
  });

  test('приложение без apps: check не ходит в сеть, в сборке поля apps нет', async () => {
    const tasks = copy('tasks', 'calls-tasks');
    expect((await run(['check'], { cwd: tasks, cli: false })).code).toBe(0);
    expect((await run(['build'], { cwd: tasks })).code).toBe(0);
    expect(api.requests).toEqual([]);
    const app = json(tasks, 'app.json') as { functions: Record<string, object> };
    expect(app).not.toHaveProperty('apps');
    for (const f of Object.values(app.functions)) expect(f).not.toHaveProperty('apps');
  });
});

describe('ship и pull', () => {
  test('несовместимый контракт и нет ответа: ничего не создано и не загружено', async () => {
    reports().functions = liveFunctions().filter(f => f.fn !== 'sales.month');
    const changed = await run(['ship', '--name', 'Планёрка']);
    expect(changed.stderr).toContain('sales.month');
    expect(changed.code).toBe(3);
    reports().functions = 'down';
    const down = await run(['ship', '--name', 'Планёрка']);
    expect(down.stderr).toContain(`GET /apps/${REPORTS}/contract: 503`);
    expect(down.code).toBe(8);
    expect(api.requests.filter((r) => r.method === 'POST')).toEqual([]);
  });

  test('вызовы видны в точках входа, после согласия загрузка проходит, о доступе бота сказано', async () => {
    const denied = await run(['ship', '--name', 'Планёрка']);
    expect(denied.code).toBe(6);
    expect(denied.stderr).toContain('не открыта sales.refresh');
    expect(uploads()).toEqual([]);
    const [own] = [...api.apps.values()].filter((a) => a.id !== REPORTS);
    own!.bot_id = BOT;
    reports().access = { rules: [{ roles: ['admin'] }, { users: [BOT] }] };
    const asked = await run(['ship', '--name', 'Планёрка']);
    expect(asked.code).toBe(4);
    expect(asked.stderr).toContain('+ summary.month действие · запускает экран · другие приложения reports sales.month от имени пользователя\n');
    const consent = asked.stderr.match(/--approve-consent-screen (\S+)/)![1]!;
    const shipped = await run(['ship', '--approve-consent-screen', consent]);
    expect(shipped.code).toBe(0);
    reports().access = { rules: [{ roles: ['admin'] }] };
    const body = uploads().at(-1)!.body as { app: { protocol: number; apps: object }; source: Record<string, string> };
    expect(body.app.apps).toHaveProperty('reports.id', REPORTS);
    expect(Object.keys(body.source)).toContain('apps.ts');
    expect(Object.keys(body.source).some(file => file.startsWith('_generated/'))).toBe(false);
    // Доступ команда только подсказывает
    expect(api.requests.filter((r) => r.method === 'PUT')).toEqual([]);
  });

  test('вторая загрузка: пока функция закрыта боту, версия не загружается', async () => {
    const closed = await run(['ship']);
    expect(closed.code).toBe(6);
    expect(closed.stderr).toContain(`боту ${BOT} не открыта sales.refresh (reports), вызовы получат platform_not_in_audience`);
    expect(closed.stderr).toContain(`pachca apps update-access ${REPORTS} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`);
    // Тот, кто читает только stdout, получает функцию и команды полем
    const json = await run(['ship', '--json']);
    expect(json.code).toBe(6);
    expect(JSON.parse(json.stdout)).toMatchObject({
      status: 'failed', exitCode: 6, error: { problems: [expect.stringMatching(/sales\.refresh \(reports\)[\s\S]*pachca apps update-access/)] },
    });
    expect(uploads()).toEqual([]);
    reports().access = { rules: [{ roles: ['admin'] }, { users: [BOT] }] };
    const shipped = await run(['ship']);
    expect(shipped.stderr).not.toContain('не открыта');
    expect(shipped.code).toBe(0);
    expect(uploads()).toHaveLength(1);
  });

  test('ship подсказывает доступ только для функций, которые вызывает бот', async () => {
    // sales.month код вызывает от имени сотрудника: открывать боту её аудиторию незачем
    reports().functions = liveFunctions().map((f) => (f.fn === 'sales.month' ? { ...f, audiences: ['analysts'] } : f));
    reports().audiences = [{ key: 'analysts', name: 'Аналитики', docs: 'Видят продажи отдела', rules: [{ tags: [86] }] }];
    const r = await run(['ship']);
    expect(r.code).toBe(6);
    expect(r.stderr).toContain(`боту ${BOT} не открыта sales.refresh`);
    expect(r.stderr).toContain(`pachca apps update-access ${REPORTS} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`);
    expect(r.stderr).not.toContain('update-audience');
  });

  test('check загруженного приложения: числа пространства в подсказках, без сети и входа видно, что осталось несверенным', async () => {
    reports().access = { rules: [{ users: [BOT] }] };
    api.limits = { args_bytes: 65_536 };
    const own = [...api.apps.values()].find((a) => a.id !== REPORTS)!;
    const full = await run(['check']);
    expect(full.stderr).toMatch(/✔ Проверка прошла\n$/);
    expect(full.code).toBe(0);
    expect(paths()).toContain(`GET /apps/${own.id}/limits`);
    const hints = () => readFileSync(join(dir, '_generated', 'server.ts'), 'utf8');
    expect(hints()).toMatch(/до 64 КБ JSON в UTF-8\. Лимиты вашего пространства на \d\d\.\d\d\.\d{4}/);

    reports().functions = 'unreachable';
    api.limits = 'unreachable';
    // На Linux закрытие tsgo иногда печатает эту строку после успешного анализа.
    const offline = await run(['check'], {
      preload: `if (process.argv[1]?.endsWith('analyze-types.js')) console.error('tsgo notices\\ncontext canceled')`,
    });
    expect(offline.stderr).toContain('tsgo notices');
    expect(offline.stderr).not.toContain('context canceled');
    expect(offline.stderr).toMatch(/✔ Проверка прошла, но неполная:\n {4}Пачка не ответила: .+ Не сверено: контракт reportsApp, лимиты пространства \(взяты сохранённые \d\d\.\d\d\.\d{4}\), доступ бота к reportsApp\. Повторите npx pachca-app check позже\n$/);
    expect(offline.code).toBe(0);
    expect(hints()).toContain('до 64 КБ JSON в UTF-8');

    const noCliRun = await run(['check'], { cli: false });
    expect(noCliRun.stderr).toMatch(/но неполная:\n {4}CLI Пачки не установлен\. Не сверено: .+ Войти может владелец или администратор пространства/);
    expect(noCliRun.code).toBe(0);
  });

  test('функция закрыта боту: check называет её отдельно и говорит, кто откроет', async () => {
    const r = await run(['check']);
    expect(r.code).toBe(3);
    expect(r.stderr).toMatch(/✖ Проверка не прошла:\n\nПриложению не хватает доступа:\nбот.+ не открыта sales\.refresh \(reports\).+ Владелец или администратор выполняет:\n +pachca apps update-access/);
  });

  test('pull возвращает apps.ts без кеша контракта', async () => {
    const own = [...api.apps.values()].find((a) => a.id !== REPORTS)!;
    expect((await run(['pull', pulled, '--app', own.id])).code).toBe(0);
    expect(readFileSync(join(pulled, 'apps.ts'), 'utf8')).toBe(readFileSync(join(dir, 'apps.ts'), 'utf8'));
    reports().functions = 'unreachable';
    expect((await run(['check'], { cwd: pulled })).stderr).toContain('нет контракта в кеше');
  });
});

describe('audit', () => {
  type Report = {
    version: number;
    app: { id: string | null; name: string };
    check: { ok: boolean; status: string; problems: string[]; reasons: { text: string }[] };
    entries: { node: string; sources: string[] }[];
    reverse: { kind: string; key: string; by: { node: string; via: string | null }[] }[];
    external: { fn: string; as: string; scopes: string[]; contract: string; access: string }[];
    limits: { receivedAt: string | null; items: { key: string; value: number; source: string }[] };
  };

  test('до первой загрузки: JSON в stdout, проверка неполная, ничего не создано', async () => {
    const cwd = copy('docs-app-calls', 'calls-audit');
    const r = await run(['audit'], { cwd });
    expect(r.code, r.stderr).toBe(0);
    const report = JSON.parse(r.stdout) as Report;
    expect(report).toMatchObject({ version: 1, app: { id: null }, check: { ok: true, status: 'partial' }, limits: { receivedAt: null } });
    expect(report.entries).toContainEqual(expect.objectContaining({ node: 'summary.month', sources: ['ui'] }));
    expect(report.external).toMatchObject([{ fn: 'sales.month', as: 'user', contract: 'live', access: 'per_user' }, { fn: 'sales.refresh', as: 'bot', contract: 'live', access: 'unchecked' }]);
    expect(r.stderr).toContain('! Проверка неполная:');
    expect(api.requests.every((x) => x.method === 'GET')).toBe(true);
  });

  test('загруженное приложение: файлы рядом, права метода видны до его внутренностей, числа пространства с источником', async () => {
    const functions = liveFunctions().map((f) => (f.fn === 'sales.month' ? { ...f, scopes: ['profile:read'] } : f));
    Object.assign(reports(), { functions, access: { rules: [{ users: [BOT] }] } });
    api.limits = { args_bytes: 65_536 };
    const r = await run(['audit', '--json', 'out/audit.json', '--html', 'out/audit.html']);
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain(`✔ Отчёт         ${join(dir, 'out', 'audit.html')}\n`);
    const report = JSON.parse(readFileSync(join(dir, 'out', 'audit.json'), 'utf8')) as Report;
    expect(report.check).toMatchObject({ ok: true, status: 'full', reasons: [] });
    expect(report.external).toMatchObject([{ fn: 'sales.month', scopes: ['profile:read'], access: 'per_user' }, { fn: 'sales.refresh', access: 'open' }]);
    expect(report.reverse.find((x) => x.kind === 'user' && x.key === 'profile:read')!.by).toEqual([{ node: 'summary.month', mode: null, via: 'reports:sales.month' }]);
    expect(report.limits.items.find((x) => x.key === 'args_bytes')).toMatchObject({ value: 65_536, source: 'company' });
    // Что внутри чужого приложения, из контракта не видно: sales.loaded закрыта, а шаг save это её дело
    for (const file of ['audit.json', 'audit.html']) expect(readFileSync(join(dir, 'out', file), 'utf8')).not.toMatch(/sales\.loaded|sales\/save|analysts/);
    expect(readFileSync(join(dir, 'out', 'audit.html'), 'utf8')).not.toMatch(/<script|https?:\/\//);
    expect(api.requests.every((x) => x.method === 'GET')).toBe(true);
    // Повторный отчёт пишется поверх прежнего, а чужой JSON команда не трогает
    expect((await run(['audit', '--json', 'out/audit.json'])).code).toBe(0);
    writeFileSync(join(dir, 'data.json'), '{"version":1}');
    const taken = await run(['audit', '--json', 'data.json']);
    expect([taken.code, taken.stderr]).toEqual([2, expect.stringContaining('--json <файл>: укажите файл .json')]);
  });

  test('с ошибками проверки отчёт есть, а код 3; если приложение не собирается, отчёта нет', async () => {
    const closed = await run(['audit', '--html', 'out/closed.html']);
    expect(closed.code).toBe(3);
    expect(closed.stderr).toContain('✖ 1 ошибка проверки, они есть в отчёте');
    const html = readFileSync(join(dir, 'out', 'closed.html'), 'utf8');
    expect(html).toContain('не открыта sales.refresh (reports)');
    // Команда для владельца перечисляет, кому открыто чужое приложение: в отчёт она не попадает
    expect(html).not.toContain('update-access');
    const broken = copy('docs-app-calls', 'calls-audit-broken');
    writeFileSync(join(broken, 'server', 'summary.ts'), 'export const = 1;\n');
    const r = await run(['audit', '--html', 'audit.html'], { cwd: broken });
    expect(r.code).toBe(3);
    expect(r.stderr).toContain('Отчёт не составлен, приложение не собирается');
    expect(existsSync(join(broken, 'audit.html'))).toBe(false);
  });
});

test('проверочная копия использует адрес из выбранного режима, неизвестный метод не пройдёт сборку', async () => {
  const fresh = copy('docs-app-calls', 'calls-mode');
  api.apps.set(STAGING, { ...reports(), id: STAGING });
  patch(fresh, 'apps.ts', `"${REPORTS}"`, `import.meta.env.MODE === "staging" ? import.meta.env.VITE_REPORTS_ID : "${REPORTS}"`);
  writeFileSync(join(fresh, '.env.staging'), `VITE_REPORTS_ID=${STAGING}\n`);
  expect((await run(['build', '--mode', 'staging'], { cwd: fresh })).code).toBe(0);
  expect(json(fresh, 'app.json').apps.reports.id).toBe(STAGING);
  expect(paths()).toEqual([`GET /apps/${STAGING}/contract`]);
  expect((await run(['build'], { cwd: fresh })).code).toBe(0);
  expect(json(fresh, 'app.json').apps.reports.id).toBe(REPORTS);
  patch(fresh, 'server/summary.ts', 'user: [reportsApp.sales.month]', 'user: [reportsApp.sales.year]');
  const wrong = await run(['build'], { cwd: fresh });
  expect(wrong.code).toBe(3);
  expect(wrong.stderr).toMatch(/Property 'year' does not exist/);
});

test('два id из окружения: одноимённые методы сохраняют разные типы аргументов', async () => {
  const fresh = copy('docs-app-calls', 'calls-two');
  const functions = liveFunctions();
  functions.find((f) => f.fn === 'sales.month')!.args = { type: 'object', properties: { month: { type: 'number' } }, required: ['month'] };
  api.apps.set(STAGING, { ...reports(), id: STAGING, functions });
  writeFileSync(join(fresh, 'apps.ts'), `import { app } from "@pachca/app-sdk/server";
export const reportsApp = app({ id: import.meta.env.VITE_REPORTS_ID });
export const secondApp = app({ id: import.meta.env.VITE_SECOND_ID });
`);
  writeFileSync(join(fresh, '.env'), `VITE_REPORTS_ID=${REPORTS}\nVITE_SECOND_ID=${STAGING}\nVITE_OTHER=unrelated\n`);
  patch(fresh, 'server/summary.ts', 'import { reportsApp }', 'import { reportsApp, secondApp }');
  patch(fresh, 'server/summary.ts', 'user: [reportsApp.sales.month]', 'user: [secondApp.sales.month, reportsApp.sales.month]');
  patch(fresh, 'server/summary.ts', 'const result =', 'const second = await ctx.apps(secondApp).user.sales.month({ month: 12 }); if (second.isErr()) return second; const result =');
  const ok = await run(['check'], { cwd: fresh });
  expect(ok.code, ok.stderr).toBe(0);
  expect(readFileSync(join(fresh, '_generated/apps-env.d.ts'), 'utf8')).not.toContain('VITE_OTHER');
  patch(fresh, 'server/summary.ts', 'month: 12', 'month: "12"');
  const wrong = await run(['check'], { cwd: fresh });
  expect(wrong.code).toBe(3);
  expect(wrong.stderr).toContain('TS2322');
});
