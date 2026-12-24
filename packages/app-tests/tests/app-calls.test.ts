// Вызов другого приложения целиком: собранный pachca-app, настоящий CLI Пачки, API Пачки понарошку.
import { execFile } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { copy, json, patch, tmp } from './apps.js';
import { fakeApi, TOKEN, type FakeApi } from './fakeapi.js';

const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve('@pachca/app-sdk/package.json')), 'dist', 'cli', 'bin.js');
const pachcaCli = join(dirname(require.resolve('@pachca/cli/package.json')), 'bin', 'run.js');
const [binDir, home, noCli, pulled] = [tmp('calls-bin'), tmp('calls-home'), tmp('calls-no-cli'), tmp('calls-pulled')];
const REPORTS = 'k3x9q2m7a1bz';
const BOT = 91234;

let api: FakeApi;
let dir: string;

type Run = { code: number; stdout: string; stderr: string };
function run(args: string[], opts: { cwd?: string; cli?: boolean } = {}): Promise<Run> {
  const env = {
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

/** Функции «Отчётов» как в контракте папки, открытые внешнему API. */
const liveFunctions = () => {
  const { functions } = JSON.parse(readFileSync(join(dir, 'apps/reports.json'), 'utf8')) as { functions: Record<string, { args: { required: string[] } }> };
  return Object.entries(functions).map(([fn, f]) => ({ fn, ...f, callers: { ui: false, api: true }, audiences: [] as string[] }));
};
const reports = () => api.apps.get(REPORTS)!;
const paths = () => api.requests.map((r) => `${r.method} ${r.path}`);
const uploads = () => api.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/versions'));

beforeAll(async () => {
  api = await fakeApi();
  for (const d of [binDir, home, noCli, pulled]) rmSync(d, { recursive: true, force: true });
  for (const d of [binDir, noCli, join(home, 'pachca')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, 'pachca', 'config.toml'), `active_profile = "admin"\n\n[profiles.admin]\ntype = "user"\ntoken = "${TOKEN}"\nuser = "Админ"\n`);
  writeFileSync(join(binDir, 'pachca'), `#!/bin/sh\nexec "${process.execPath}" "${pachcaCli}" "$@"\n`);
  chmodSync(join(binDir, 'pachca'), 0o755);
  dir = copy('docs-app-calls', 'calls-app');
});
beforeEach(() => {
  api.apps.set(REPORTS, {
    id: REPORTS, name: 'Отчёты', icon: null, listed: true, version: 4, files: {}, declared: [], secrets: new Set(), bot_id: 555,
    functions: liveFunctions(), access: { rules: [{ roles: ['admin'] }] }, audiences: [],
  });
  api.requests.length = 0;
});
afterAll(() => api.close());

describe('сборка и проверка', () => {
  test('build: контракт в app.json, ни одного запроса и без CLI Пачки', async () => {
    const r = await run(['build'], { cli: false });
    expect(r.stderr).not.toContain('контракт не сверен');
    expect(r.code).toBe(0);
    const app = json(dir, 'app.json') as { apps: Record<string, { id: string; functions: Record<string, { returns?: unknown }> }>; functions: Record<string, { apps?: unknown }> };
    expect(app.apps.reports!.id).toBe(REPORTS);
    expect(Object.keys(app.apps.reports!.functions)).toEqual(['sales.month', 'sales.refresh']);
    expect(app.apps.reports!.functions['sales.refresh']).not.toHaveProperty('returns');
    expect(app.functions['summary.month']!.apps).toEqual({ reports: { user: ['sales.month'] } });
    expect(app.functions['loads.refresh']!.apps).toEqual({ reports: { bot: ['sales.refresh'] } });
    await run(['build']);
    expect(api.requests).toEqual([]);
  });

  test('check сверяет контракт одним запросом', async () => {
    const r = await run(['check']);
    expect(r.stderr).not.toContain('контракт не сверен');
    expect(r.code).toBe(0);
    expect(paths()).toEqual([`GET /apps/${REPORTS}/contract`]);
  });

  test('check без CLI Пачки и когда Пачка не отвечает: предупреждение, код 0', async () => {
    const offline = await run(['check'], { cli: false });
    expect(offline.stderr).toContain('! reports: контракт не сверен, нужен вход владельца или администратора');
    expect(offline.code).toBe(0);
    reports().functions = 'down';
    const down = await run(['check']);
    expect(down.stderr).toContain('! reports: контракт не сверен, Пачка не ответила');
    expect(down.code).toBe(0);
  });

  test('контракт несовместим или приложения нет: код 3', async () => {
    const live = liveFunctions();
    live[0]!.args.required.push('team');
    reports().functions = live.map((f, i) => (i ? f : { ...f, args: { ...f.args, properties: { month: { type: 'string' }, team: { type: 'string' } } } }));
    const changed = await run(['check']);
    expect(changed.stderr).toContain('reports: функция sales.month изменилась: args.team теперь обязателен. Выполните npx pachca-app use reports и загрузите версию');
    expect(changed.code).toBe(3);
    api.apps.delete(REPORTS);
    const gone = await run(['check']);
    expect(gone.stderr).toContain(`reports (${REPORTS}): приложения нет в этом пространстве или у него нет версии`);
    expect(gone.code).toBe(3);
  });

  test('контракт не разобрать: check и build называют файл и причину, а не советуют новую привязку', async () => {
    const torn = copy('docs-app-calls', 'calls-torn');
    writeFileSync(join(torn, 'apps/reports.json'), '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> main\n');
    for (const command of ['check', 'build']) {
      const r = await run([command], { cwd: torn });
      expect(r.stderr).toContain('apps/reports.json: это не JSON. Удалите файл и запишите контракт заново: npx pachca-app use <id> --as reports');
      expect(r.stderr).not.toContain('приложения reports нет в apps');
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
    reports().functions = liveFunctions().slice(1);
    const changed = await run(['ship', '--name', 'Планёрка']);
    expect(changed.stderr).toContain('reports: функции sales.month нет среди открытых другим приложениям');
    expect(changed.code).toBe(3);
    reports().functions = 'down';
    const down = await run(['ship', '--name', 'Планёрка']);
    expect(down.stderr).toContain('Повторите ту же команду: npx pachca-app ship --name Планёрка');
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
    expect(Object.keys(body.source)).toContain('apps/reports.json');
    // Доступ команда только подсказывает
    expect(api.requests.filter((r) => r.method === 'PUT')).toEqual([]);
  });

  test('вторая загрузка: пока функция закрыта боту, версия не загружается', async () => {
    const closed = await run(['ship']);
    expect(closed.code).toBe(6);
    expect(closed.stderr).toContain(`боту ${BOT} не открыта sales.refresh (reports), вызовы получат not_in_audience`);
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

  test('use печатает доступ только для функций, которые вызывает бот', async () => {
    // sales.month код вызывает от имени сотрудника: открывать боту её аудиторию незачем
    reports().functions = liveFunctions().map((f) => (f.fn === 'sales.month' ? { ...f, audiences: ['analysts'] } : f));
    reports().audiences = [{ key: 'analysts', name: 'Аналитики', docs: 'Видят продажи отдела', rules: [{ tags: [86] }] }];
    const r = await run(['use', 'reports']);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain(`Боту вашего приложения (id ${BOT}) нужен доступ отдельно, он вызывает sales.refresh. Владелец или администратор выполняет:`);
    expect(r.stderr).toContain(`pachca apps update-access ${REPORTS} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`);
    expect(r.stderr).not.toContain('update-audience');
  });

  test('pull возвращает контракт', async () => {
    const own = [...api.apps.values()].find((a) => a.id !== REPORTS)!;
    expect((await run(['pull', pulled, '--app', own.id])).code).toBe(0);
    expect(readFileSync(join(pulled, 'apps/reports.json'), 'utf8')).toBe(readFileSync(join(dir, 'apps/reports.json'), 'utf8'));
  });
});

test('use: контракт из ответа Пачки, с ним проходит check, без функции check называет её', async () => {
  const fresh = copy('docs-app-calls', 'calls-use');
  const before = readFileSync(join(fresh, 'apps/reports.json'), 'utf8');
  rmSync(join(fresh, 'apps'), { recursive: true });
  const none = await run(['build'], { cwd: fresh });
  expect(none.code).toBe(3);
  expect(none.stderr).toMatch(/server\/(loads|summary)\.ts:\d+: приложения reports нет в apps, выполните npx pachca-app use <id> --as reports/);
  const used = await run(['use', REPORTS, '--as', 'reports'], { cwd: fresh });
  expect(used.code).toBe(0);
  expect(used.stderr).toContain('В коде: import { reportsApp } from "../_generated/apps", вызов ctx.apps(reportsApp).');
  expect(readFileSync(join(fresh, '_generated/apps.ts'), 'utf8')).toContain('export const reportsApp = { kind: "app", name: "reports" } as const;');
  expect(used.stderr).toContain('Сначала создайте приложение и откройте доступ боту');
  expect(readFileSync(join(fresh, 'apps/reports.json'), 'utf8')).toBe(before);
  expect((await run(['check'], { cwd: fresh })).code).toBe(0);
  patch(fresh, 'server/summary.ts', 'user: ["sales.month"]', 'user: ["sales.year"]');
  const wrong = await run(['build'], { cwd: fresh });
  expect(wrong.code).toBe(3);
  expect(wrong.stderr).toContain('sales.year');
});
