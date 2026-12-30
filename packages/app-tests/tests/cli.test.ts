import { execFile, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { copy, patch, tmp } from './apps.js';
import { fakeApi, TOKEN, type FakeApi } from './fakeapi.js';

const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve('@pachca/app-sdk/package.json')), 'dist', 'cli', 'bin.js');
const pachcaCli = join(dirname(require.resolve('@pachca/cli/package.json')), 'bin', 'run.js');
const binDir = tmp('cli-bin');

let api: FakeApi;
let dir: string;
const home = tmp('cli-home');
const jobsWarning = expect.stringContaining('tasks.jobs: чтение _scheduled');

const envOf = (): Record<string, string | undefined> => ({
  PATH: `${binDir}:/usr/bin:/bin`,
  HOME: home,
  XDG_CONFIG_HOME: home,
  PACHCA_API_URL: api.url,
  PACHCA_SKIP_NEW_VERSION_CHECK: '1',
  NO_COLOR: '1',
});

type Run = { code: number; stdout: string; stderr: string };

function run(args: string[], opts: { cwd?: string; env?: Record<string, string | undefined>; input?: string } = {}): Promise<Run> {
  const env = { ...envOf(), ...opts.env };
  return new Promise((done) => {
    const child = execFile(process.execPath, [bin, ...args], { cwd: opts.cwd ?? dir, env: env as NodeJS.ProcessEnv, maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }),
    );
    child.stdin!.end(opts.input ?? '');
  });
}

const stateFile = (d: string) => join(d, readdirSync(d).find((n) => /^\.pachca-app\..+\.json$/.test(n)) ?? '.pachca-app.json');
const stateOf = (d: string) => {
  const f = stateFile(d);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, { id: string; version: number; pending?: true }>) : {};
};
const creates = () => api.requests.filter((r) => r.method === 'POST' && r.path === '/apps');
const versions = () => api.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/versions'));
const uploads = () => versions().filter((r) => !r.body!.preview);

beforeAll(async () => {
  api = await fakeApi();
  dir = copy('tasks', 'cli-tasks');
  for (const d of ['cli-home', 'cli-pulled', 'cli-pulled-copy', 'cli-pulled-other', 'cli-pulled-denied', 'cli-bin', 'cli-empty-path', 'cli-nobody']) rmSync(tmp(d), { recursive: true, force: true });
  mkdirSync(join(home, 'pachca'), { recursive: true });
  mkdirSync(tmp('cli-empty-path'));
  writeFileSync(join(home, 'pachca', 'config.toml'), `active_profile = "admin"\n\n[profiles.admin]\ntype = "user"\ntoken = "${TOKEN}"\nuser = "Админ"\n`);
  mkdirSync(binDir);
  writeFileSync(join(binDir, 'pachca'), `#!/bin/sh\nexec "${process.execPath}" "${pachcaCli}" "$@"\n`);
  chmodSync(join(binDir, 'pachca'), 0o755);
});
afterAll(() => api.close());

describe('ship', () => {
  let consent = '';

  test('новые права без терминала и без --approve-consent-screen: ничего не загружено, команда с согласием на это приложение', async () => {
    const r = await run(['ship', '--name', 'Задачи']);
    expect(r.code).toBe(4);
    // список целиком из предпросмотра: до согласия загрузка не отправлена
    expect(r.stderr).toMatch(/✔ Предпросмотр  станет версией 1 .*\n  ! Права         приложение сможет:\n/);
    expect(r.stderr).not.toContain('Загрузка');
    expect(uploads()).toHaveLength(0);
    expect(r.stderr).not.toContain('ошибка');
    expect(r.stderr).not.toContain('изменились');
    expect(r.stderr).toContain('Отправка сообщений');
    consent = r.stderr.match(/npx pachca-app ship --approve-consent-screen (\S+:h[0-9a-f]+)/)?.[1] ?? '';
    expect(consent.split(':')[0]).toBe(stateOf(dir).production!.id);
    expect(r.stderr).toContain(`--approve-consent-screen ${consent} --name Задачи\n`);
    // до загрузки видно, кто и что запускает, и что будет с базой
    expect(r.stderr).toContain('! Точки входа   кто и что запускает:\n');
    expect(r.stderr).toContain('    + tasks.add мутация · запускает экран, API · пишет tasks\n');
    expect(r.stderr).toContain('    + tasks.list запрос · запускает экран · читает tasks · файлы чтение\n');
    expect(r.stderr).toContain('    + tasks.crm вебхук · запускает вебхук\n');
    expect(r.stderr).not.toContain('tasks.addFromHook');
    expect(r.stderr).toContain('! База          после загрузки:\n    · Таблица tasks создана\n');
    expect(r.stderr).not.toContain('Таблица _scheduled');
    expect(r.stderr).toContain('✔ Очередь       без изменений\n');
    expect(r.stderr).toContain('✔ Потребители   без изменений\n');
    expect(r.stderr.indexOf('Таблица tasks создана')).toBeLessThan(r.stderr.indexOf('Ничего не загружено'));
    expect(creates()).toHaveLength(1);
    expect(creates()[0]!.body!.id).toMatch(/^[0-9a-z]{12}$/);
    const [app] = [...api.apps.values()];
    expect(app).toMatchObject({ name: 'Задачи', version: 0 });
    expect(stateOf(dir)).toEqual({ production: { id: app!.id, version: 0 } });
  });

  test('согласие на другой список, на другое приложение или без приложения: снова consent_required, ничего не загружено', async () => {
    const [id, hash] = consent.split(':');
    const foreign = `Согласие из --approve-consent-screen дано не приложению ${id}`;
    const other = await run(['ship', '--approve-consent-screen', `${id}:h0`]);
    expect(other.code).toBe(4);
    expect(other.stderr).not.toContain(foreign);
    for (const value of [`k3x9q2m7a1bz:${hash}`, hash!]) {
      const r = await run(['ship', '--approve-consent-screen', value]);
      expect(r.code).toBe(4);
      expect(r.stderr).toContain(foreign);
      expect(r.stderr).toContain(`--approve-consent-screen ${consent}`);
    }
    expect(uploads()).toHaveLength(0);
    expect([...api.apps.values()][0]!.version).toBe(0);
  });

  test('--json и --html без согласия: отчёт в stdout, страница для человека, код 4 и команда без --html', async () => {
    const r = await run(['ship', '--json', '--html', 'out/consent.html']);
    const { id } = stateOf(dir).production!;
    expect(r.code).toBe(4);
    const report = JSON.parse(r.stdout) as Record<string, unknown>;
    expect(report).toMatchObject({
      status: 'consent_required', exitCode: 4, mode: 'production', app: id, web: null, version: null, approve: consent, error: null,
      items: [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create' }],
      migrations: ['Таблица tasks создана'],
      command: `npx pachca-app ship --approve-consent-screen ${consent} --json`,
      html: join(realpathSync(dir), 'out', 'consent.html'),
    });
    expect(report.entries).toContainEqual({ fn: 'tasks.crm', kind: 'webhook', rights: { callers: ['webhook'] } });
    expect((report.diff as { status: string }[]).every((d) => d.status === 'added')).toBe(true);
    // список для человека остаётся в stderr
    expect(r.stderr).toContain('Права         приложение сможет:');
    expect(r.stderr).toContain(`${report.command as string}\n`);
    const page = readFileSync(join(dir, 'out', 'consent.html'), 'utf8');
    // приложение создано с --name, папка называется cli-tasks: на странице название из Пачки
    for (const text of ['<h1>Задачи</h1>', 'Отправка сообщений', 'tasks.crm', 'Таблица tasks создана', consent]) expect(page).toContain(text);
    expect(page).not.toContain('Таблица _scheduled');
    expect(page).not.toContain('Индекс _scheduled');
    expect(page).not.toContain('class="mark new"');
    expect([...api.apps.values()][0]!.version).toBe(0);
  });

  test('--html, который не записать: предупреждение в терминале и в отчёте, код прежний', async () => {
    const r = await run(['ship', '--json', '--html', 'schema.ts/consent.html']);
    expect(r.code).toBe(4);
    expect(r.stderr).toContain('! Отчёт не записан: E');
    expect(JSON.parse(r.stdout)).toMatchObject({ status: 'consent_required', html: null, warnings: [jobsWarning, expect.stringContaining('Отчёт не записан: E')] });
  });

  test('с подтверждением: версия загружена, папка запомнила её номер', async () => {
    const r = await run(['ship', '--approve-consent-screen', consent]);
    expect(r.stderr).toContain('версия 1');
    expect(r.code).toBe(0);
    const [app] = [...api.apps.values()];
    expect(r.stdout).toBe(`${app!.id}\n`);
    // изменения базы видны до загрузки, после неё не повторяются
    expect(r.stderr).toMatch(/✔ Права         подтверждены\n[\s\S]*! База          после загрузки:\n    · Таблица tasks создана\n[\s\S]*✔ Загрузка      версия 1 /);
    expect(r.stderr.match(/База  /g)).toHaveLength(1);
    expect(r.stderr).toContain('tasks.jobs: чтение _scheduled');
    expect(r.stderr).not.toMatch(/(?:Таблица |Индекс )_scheduled|_scheduled[.]/);
    expect(r.stderr).toContain('  ! Не заданы секреты: ORDERS_SECRET. ');
    expect(r.stderr).toContain('Задать:\n    npx pachca-app secret set ORDERS_SECRET\n');
    expect(stateOf(dir).production).toEqual({ id: app!.id, version: 1 });
    const body = uploads().at(-1)!.body as { app: { sdk: string; protocol: number }; source: Record<string, string>; base_version: number; approve: string };
    // Пачке уходит её хэш, без приложения
    expect(body).toMatchObject({ base_version: 0, approve: consent.split(':')[1] });
    expect(body.app.sdk).toBe('0.0.0');
    expect(typeof body.app.protocol).toBe('number');
    expect(Object.keys(body.source)).toContain('schema.ts');
    expect(Object.keys(body.source).some((f) => /^(dist|_generated|node_modules)\//.test(f) || f.startsWith('.pachca-app'))).toBe(false);
  });

  test('без изменений прав следующая версия идёт от номера папки без вопросов, заданный секрет не называется; --json отчитывается о ней, --html писать нечего', async () => {
    expect((await run(['secret', 'set', 'ORDERS_SECRET'], { input: 'sk_test\n' })).code).toBe(0);
    const r = await run(['ship', '--json', '--html', 'none.html']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({
      status: 'released', exitCode: 0, mode: 'production', app: stateOf(dir).production!.id, web: null, version: 2,
      items: [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create', new: false }],
      entries: expect.arrayContaining([{ fn: 'tasks.crm', kind: 'webhook', rights: { callers: ['webhook'] } }]), diff: [], migrations: [], queue: [], affected: [], warnings: [jobsWarning],
      approve: null, command: null, html: null, error: null,
    });
    expect(r.stderr).toContain('✔ Отчёт         не нужен, права подтверждены\n');
    expect(r.stderr).not.toContain('Не заданы секреты');
    expect(existsSync(join(dir, 'none.html'))).toBe(false);
    // сначала предпросмотр той же сборки, потом загрузка
    expect(versions().slice(-2).map((v) => v.body!.preview)).toEqual([true, undefined]);
    expect({ ...versions().at(-2)!.body, preview: undefined }).toEqual({ ...versions().at(-1)!.body, preview: undefined });
    expect(r.stderr).toMatch(/✔ Предпросмотр  станет версией 2 [\s\S]*✔ Права         без изменений\n  ✔ База          без изменений\n[\s\S]*✔ Загрузка      версия 2 /);
    expect(uploads().at(-1)!.body).toMatchObject({ base_version: 1 });
    expect(uploads().at(-1)!.body).not.toHaveProperty('approve');
    expect(Object.values(stateOf(dir))[0]!.version).toBe(2);
  });

  test('очередь и потребители видны до загрузки и её не останавливают', async () => {
    const [app] = [...api.apps.values()];
    const { version } = app!;
    api.impact = {
      queue: [{ entry_fn: 'tasks.plan', fn: 'tasks.sync', step: 'save', count: 3, reason: 'нет обработчика tasks.sync, шаг save' }],
      affected: [{ app_id: 'm4n8r1t6c2qx', app_name: 'Дашборд', fn: 'index.open', target_fn: 'tasks.list', as: 'user', reason: 'нужны новые права сотрудника chats:read', new_scopes: ['chats:read'], new_connectors: [] }],
    };
    try {
      const r = await run(['ship', '--json']);
      expect(r.code).toBe(0);
      const queue = '! Очередь       версия не подходит запускам, которые ждут:\n    · tasks.plan → tasks.sync, шаг save: 3 запуска. Причина: нет обработчика tasks.sync, шаг save\n';
      const consumers = '! Потребители   версия затронет другие приложения:\n    · Дашборд: index.open вызывает tasks.list от имени пользователя. Причина: нужны новые права сотрудника chats:read\n';
      expect(r.stderr).toContain(queue + '  ' + consumers);
      expect(r.stderr.indexOf(queue)).toBeLessThan(r.stderr.indexOf('Загрузка'));
      expect(JSON.parse(r.stdout)).toMatchObject({ status: 'released', version: version + 1, ...api.impact });
      // то же в списке, который ждёт согласия
      const { consented } = app!;
      app!.consented = 'другие права';
      const asks = await run(['ship', '--json', '--html', 'impact.html']);
      app!.consented = consented;
      expect(asks.code).toBe(4);
      expect(asks.stderr).toContain(queue);
      expect(asks.stderr.split(queue)).toHaveLength(2);
      expect(JSON.parse(asks.stdout)).toMatchObject({ status: 'consent_required', ...api.impact });
      expect(readFileSync(join(dir, 'impact.html'), 'utf8')).toContain('<li>tasks.plan → tasks.sync, шаг save: 3 запуска. Причина: нет обработчика tasks.sync, шаг save</li>');
    } finally {
      api.impact = undefined;
      app!.version = version;
      writeFileSync(stateFile(dir), JSON.stringify({ ...stateOf(dir), production: { id: app!.id, version } }));
    }
  });

  test('ответ на предпросмотр потерялся или это не предпросмотр: загрузка не отправлена', async () => {
    const before = uploads().length;
    api.preview = 'lost';
    const lost = await run(['ship', '--profile', 'admin']);
    expect(lost.code).toBe(8);
    expect(lost.stderr).toContain('Предпросмотр версии не пришёл, ничего не загружено. Повторите ту же команду: npx pachca-app ship --profile admin');
    api.preview = 'ignored';
    const ignored = await run(['ship', '--json']);
    api.preview = undefined;
    expect(ignored.code).toBe(1);
    expect(ignored.stderr).toContain('могла сразу загрузить версию. Проверьте журнал приложения, запись «загружена версия»: npx pachca-app logs');
    expect(JSON.parse(ignored.stdout)).toMatchObject({ status: 'failed', version: null, items: null, queue: null });
    expect(uploads()).toHaveLength(before);
  });

  test('права поменялись: команда согласия повторяет флаги запуска', async () => {
    const [app] = [...api.apps.values()];
    const approved = app!.consented;
    const before = uploads().length;
    app!.consented = 'другие права';
    const r = await run(['ship', '--profile', 'admin', '--app', app!.id, '--name', 'Мои задачи', '--force']);
    expect(r.code).toBe(4);
    expect(r.stderr).toContain('Права         изменились, приложение сможет:');
    expect(r.stderr).toContain(`npx pachca-app ship --approve-consent-screen ${consent} --name 'Мои задачи' --app ${app!.id} --force --profile admin\n`);
    expect(uploads()).toHaveLength(before);
    app!.consented = approved;
  });

  test('предпросмотр без точек входа: подробный список приходит в отказе загрузки', async () => {
    const [app] = [...api.apps.values()];
    const { consented, version } = app!;
    const before = uploads().length;
    app!.consented = 'другие права';
    api.preview = 'brief';
    try {
      const r = await run(['ship', '--json']);
      expect(r.code).toBe(4);
      expect(r.stderr).toMatch(/✔ Предпросмотр  .*\n  ! Загрузка      ждёт согласия на права\n  ! Права         изменились, приложение сможет:\n/);
      expect(r.stderr).toContain('! Точки входа   без изменений\n');
      const report = JSON.parse(r.stdout) as Record<string, unknown>;
      expect(report).toMatchObject({ status: 'consent_required', approve: consent, diff: [], migrations: [] });
      expect(report.entries).toContainEqual({ fn: 'tasks.crm', kind: 'webhook', rights: { callers: ['webhook'] } });
      expect(uploads()).toHaveLength(before + 1);
      expect(uploads().at(-1)!.body).not.toHaveProperty('approve');
      expect(app!.version).toBe(version);
    } finally {
      api.preview = undefined;
      app!.consented = consented;
    }
  });

  test('права текущей версии изменились после предпросмотра: список из отказа загрузки', async () => {
    api.refusal = { status: 409, code: 'consent_required', message: 'Права изменились', payload: { hash: 'h1', items: [{ kind: 'net', text: 'Не ходит во внешнюю сеть', scope: '', new: false }], migrations: ['Таблица notes создана'] } };
    try {
      const r = await run(['ship', '--json']);
      expect(r.code).toBe(4);
      expect(r.stderr).toMatch(/✔ Права         без изменений\n[\s\S]*! Загрузка      ждёт согласия на права\n  ! Права         прежние, изменилось другое, приложение сможет:\n/);
      // точки входа предпросмотра сравнивались с прежней версией, их не показываем
      expect(r.stderr).not.toContain('Точки входа');
      expect(r.stderr).toContain('! База          после загрузки:\n    · Таблица notes создана\n');
      expect(JSON.parse(r.stdout)).toMatchObject({ status: 'consent_required', entries: null, diff: null, migrations: ['Таблица notes создана'], queue: [], affected: [] });
    } finally {
      api.refusal = undefined;
    }
  });

  test('точки входа изменились: дифф от текущей версии и изменения базы до подтверждения, ничего не загружено', async () => {
    const [app] = [...api.apps.values()];
    const { consented, entries, version } = app!;
    app!.consented = 'другие права';
    app!.entries = [
      ...entries!.filter((e) => e.fn !== 'tasks.whoami').map((e) => (e.fn === 'tasks.list' ? { ...e, rights: { ...e.rights, files: [], fetch: ['old.example.com'] } } : e)),
      { fn: 'tasks.old', kind: 'query', rights: { callers: ['ui'] } },
    ];
    api.migrations = ['Поле tasks.due добавлено'];
    try {
      const r = await run(['ship']);
      expect(r.code).toBe(4);
      expect(r.stderr).toContain('! Точки входа   изменились:\n');
      expect(r.stderr).toContain('    ~ tasks.list · добавлено файлы чтение · убрано сеть old.example.com\n');
      expect(r.stderr).toContain('    + tasks.whoami действие · запускает экран\n');
      expect(r.stderr).toContain('    − tasks.old убрана\n');
      expect(r.stderr).not.toContain('tasks.add ');
      expect(r.stderr).toContain('! База          после загрузки:\n    · Поле tasks.due добавлено\n');
      // папка без записи о приложении: версии она не знает, а сравнивать есть с чем
      const other = copy('tasks', 'cli-forced');
      const forced = await run(['ship', '--app', app!.id, '--force', '--html', 'consent.html'], { cwd: other });
      expect(forced.code).toBe(4);
      expect(forced.stderr).toContain('Права         изменились, приложение сможет:');
      expect(forced.stderr).toContain('! Точки входа   изменились:\n');
      const page = readFileSync(join(other, 'consent.html'), 'utf8');
      expect(page).toContain('<span class="mark new">новая</span>');
      expect(page).toContain('<summary>Все точки входа: ');
      expect(app!.version).toBe(version);
    } finally {
      Object.assign(app!, { consented, entries });
      api.migrations = undefined;
    }
  });

  test('ответ на загрузку потерялся: повтор той же сборки безопасен', async () => {
    api.lose = true;
    const r = await run(['ship', '--profile', 'admin']);
    expect(r.code).toBe(8);
    expect(r.stderr).toContain('без изменений в папке: npx pachca-app ship --profile admin. Повтор той же сборки безопасен');
    expect(r.stderr).not.toContain('(npx pachca-app ship)');
    api.lose = true;
    const forced = await run(['ship', '--force']);
    expect(forced.code).toBe(8);
    expect(forced.stderr).not.toContain('безопасен');
    expect(forced.stderr).toContain('С --force повтор загрузит ту же сборку ещё одной версией');
    expect(stateOf(dir).production!.version).toBe(2);
    const [app] = [...api.apps.values()];
    app!.version = 2;
  });

  test('сбой платформы release_failed: без совета повторять, журнал и поддержка', async () => {
    api.refusal = { status: 500, code: 'release_failed', message: 'Платформа приложений не смогла загрузить версию', payload: null };
    try {
      for (const force of [[], ['--force']]) {
        const r = await run(['ship', ...force, '--profile', 'admin']);
        expect(r.code).toBe(1);
        expect(r.stderr).toContain('Платформа приложений не смогла загрузить версию');
        expect(r.stderr).toContain('напишите в поддержку Пачки');
        expect(r.stderr).toMatch(/npx pachca-app logs .*--profile admin/);
        expect(r.stderr).not.toContain('Ответ на загрузку не пришёл');
        expect(r.stderr).not.toContain('Повторите ту же команду');
        expect(stateOf(dir).production!.version).toBe(2);
      }
    } finally {
      api.refusal = undefined;
    }
  });

  test('приложение загрузили из другой папки: version_conflict и путь через pull', async () => {
    const [app] = [...api.apps.values()];
    app!.version = 5;
    const r = await run(['ship', '--mode', 'production', '--profile', 'admin']);
    expect(r.code).toBe(7);
    expect(r.stderr).toContain(`обновили до версии 5, а эта папка сделана от версии 2`);
    expect(r.stderr).toContain(`(npx pachca-app pull ../<папка> --app ${app!.id} --profile admin)`);
    expect(stateOf(dir).production!.version).toBe(2);
  });

  test('SDK ниже минимальной версии платформы: sdk_outdated и команда обновления, ничего не загружено', async () => {
    api.sdk = '2099.1.0';
    try {
      const r = await run(['ship', '--force', '--profile', 'admin']);
      expect(r.code).toBe(5);
      expect(r.stderr).toContain('не ниже 2099.1.0. Обновите SDK и загрузите снова:\n\n  npm install @pachca/app-sdk@latest');
      expect(r.stderr).toContain('\n  npx pachca-app ship --force --profile admin\n');
      expect(r.stderr.match(/@pachca\/app-sdk@latest/g)).toHaveLength(1);
      expect(r.stderr.match(/npx pachca-app ship/g)).toHaveLength(1);
      expect(stateOf(dir).production!.version).toBe(2);
    } finally {
      api.sdk = undefined;
    }
  });

  test('отказы загрузки с проблемами: список проблем и что чинить по коду, ничего не загружено', async () => {
    const errors = JSON.parse(readFileSync(require.resolve('@pachca/app-sdk/contract/errors.json'), 'utf8')) as { deploy: Record<string, number | string> };
    const coded = ['version_conflict', 'consent_required', 'sdk_outdated'];
    const fix: Record<string, string> = {
      protocol_unsupported: 'затем npx pachca-app ship --force',
      manifest_invalid: 'Исправьте объявления функций',
      artifact_invalid: 'npx pachca-app check',
      migration_blocked: 'https://dev.pachca.com/guides/apps/migrations',
      quota_exceeded: 'Лишние вебхуки уберите из кода этого приложения. Убрать их из других приложений',
    };
    const codes = Object.keys(errors.deploy).filter((c) => !c.startsWith('_') && !coded.includes(c));
    expect(codes.sort()).toEqual(Object.keys(fix).sort());
    try {
      for (const code of codes) {
        api.refusal = { status: errors.deploy[code] as number, code, message: 'текст', payload: { problems: [`проблема ${code}`], accepted: code === 'protocol_unsupported' ? [4] : undefined } };
        const r = await run(['ship', '--force']);
        expect(r.code).toBe(code === 'protocol_unsupported' ? 5 : 6);
        expect(r.stderr).toContain(`Загрузка отклонена (${code})`);
        expect(r.stderr).toContain(`проблема ${code}`);
        expect(r.stderr).toContain(fix[code]);
        if (code === 'protocol_unsupported') expect(r.stderr).toContain('Платформа принимает протокол 4');
      }
      const json = await run(['ship', '--force', '--json']);
      expect(json.code).toBe(6);
      expect(JSON.parse(json.stdout)).toMatchObject({
        status: 'failed', exitCode: 6, app: stateOf(dir).production!.id, version: null, items: null, error: { code: codes.at(-1), problems: [`проблема ${codes.at(-1)}`] },
      });
      expect(stateOf(dir).production!.version).toBe(2);
    } finally {
      api.refusal = undefined;
    }
  });

  test('сборка больше предела и права, которые не выдаются приложениям: отказ версии с подсказкой', async () => {
    try {
      api.refusal = { status: 413, code: 'too_long', message: 'Сборка с исходниками больше 32 МБ', payload: null };
      const big = await run(['ship', '--force']);
      expect(big.code).toBe(6);
      expect(big.stderr).toContain('· Сборка с исходниками больше 32 МБ');
      expect(big.stderr).toContain('Уменьшите папку приложения');
      api.refusal = { status: 422, code: 'invalid', message: 'Скоуп webhooks:write не выдаётся приложениям', payload: null };
      const scope = await run(['ship', '--force']);
      expect(scope.code).toBe(6);
      expect(scope.stderr).toContain('· Скоуп webhooks:write не выдаётся приложениям');
      expect(scope.stderr).toContain('объявления функций');
      expect(stateOf(dir).production!.version).toBe(2);
    } finally {
      api.refusal = undefined;
    }
  });

  test('consent_required без payload (CLI Пачки без подробностей отказа): просьба обновить CLI, ничего не загружено', async () => {
    api.refusal = { status: 409, code: 'consent_required', message: 'Права изменились', payload: null };
    try {
      const r = await run(['ship', '--force']);
      expect(r.code).toBe(1);
      expect(r.stderr).toContain('npm i -g @pachca/cli@latest, затем повторите npx pachca-app ship --force');
      expect(r.stderr).not.toContain('TypeError');
      expect(stateOf(dir).production!.version).toBe(2);
    } finally {
      api.refusal = undefined;
    }
  });

  test('--force загружает поверх; изменения таблиц без служебной', async () => {
    api.migrations = ['Таблица notes создана', '_scheduled.errorCode добавлено (string)', 'Индекс _scheduled.by_state пересоздан'];
    const r = await run(['ship', '--force']);
    api.migrations = undefined;
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/! База          после загрузки:\n    · Таблица notes создана\n[\s\S]*✔ Загрузка      версия 6 /);
    expect(r.stderr).toContain('tasks.jobs: чтение _scheduled');
    expect(r.stderr).not.toMatch(/(?:Таблица |Индекс )_scheduled|_scheduled[.]/);
    expect(stateOf(dir).production!.version).toBe(6);
  });

  test('--mode staging: отдельное приложение режима, согласие рабочего приложения для него не действует, незаданные секреты с командой для копии и в отчёте --json', async () => {
    const r = await run(['ship', '--mode', 'staging', '--approve-consent-screen', consent]);
    expect(r.code).toBe(4);
    const state = stateOf(dir);
    expect(Object.keys(state).sort()).toEqual(['production', 'staging']);
    const { id } = state.staging!;
    expect(api.apps.get(id)).toMatchObject({ name: 'cli-tasks (staging)', version: 0 });
    expect(r.stderr).toContain(`дано не приложению ${id}`);
    // список прав тот же, поэтому и хэш Пачки тот же: различает согласия только приложение
    const own = `${id}:${consent.split(':')[1]}`;
    expect(r.stderr).toContain(`npx pachca-app ship --approve-consent-screen ${own} --mode staging\n`);
    const shipped = await run(['ship', '--json', '--mode', 'staging', '--approve-consent-screen', own]);
    expect(shipped.code).toBe(0);
    expect(shipped.stderr).toContain('  ! Не заданы секреты: ORDERS_SECRET. ');
    expect(shipped.stderr).toContain('Задать:\n    npx pachca-app secret set ORDERS_SECRET --mode staging\n');
    expect(JSON.parse(shipped.stdout)).toMatchObject({
      status: 'released', mode: 'staging', app: id, version: 1,
      warnings: [jobsWarning, expect.stringMatching(/^Не заданы секреты: ORDERS_SECRET\. .+ Задать:\n {4}npx pachca-app secret set ORDERS_SECRET --mode staging$/)],
    });
    expect(api.apps.get(id)!.version).toBe(1);
  });

  test('согласие на копию не загружает рабочее приложение, даже если список прав тот же', async () => {
    const { production, staging } = stateOf(dir);
    const app = api.apps.get(production!.id)!;
    const { consented, version } = app;
    app.consented = 'другие права';
    try {
      const r = await run(['ship', '--approve-consent-screen', `${staging!.id}:${consent.split(':')[1]}`]);
      expect(r.code).toBe(4);
      expect(r.stderr).toContain(`дано не приложению ${production!.id}`);
      expect(app.version).toBe(version);
    } finally {
      app.consented = consented;
    }
  });

  describe('в терминале', () => {
    const items = [{ kind: 'bot', text: 'Отправка сообщений', new: true }];
    const plan = { preview: true, version: 7, hash: 'h1', items, entries: [], diff: [], migrations: ['Таблица notes создана'], approve: 'h1', warnings: [], queue: [], affected: [] };

    /** Загрузка с ответами Пачки по порядку, на вопрос ответ «да». */
    const answered = async (answers: object[]) => {
      const { ship } = (await import(join(dirname(bin), 'commands.js'))) as { ship: (io: unknown, a: unknown, opts: unknown) => Promise<unknown> };
      const asked: string[] = [];
      const sent: Record<string, unknown>[] = [];
      let err = '';
      const io = {
        cwd: dir, env: { NO_COLOR: '1' }, tty: true, outTty: true, err: (t: string) => void (err += t), out: () => {},
        ask: async (q: string) => (asked.push(q), 'да'),
        exec: async (_: string, args: string[], o?: { input?: string }) => {
          if (args[1] === 'GET') return { status: 0, stdout: '{"data":[]}', stderr: '', missing: false };
          sent.push(JSON.parse(o!.input!) as Record<string, unknown>);
          const answer = answers.shift()!;
          const ok = 'data' in answer;
          return { status: ok ? 0 : 1, stdout: ok ? JSON.stringify(answer) : '', stderr: ok ? '' : JSON.stringify({ error: 'отказ', ...answer }), missing: false };
        },
      };
      const state = readFileSync(stateFile(dir), 'utf8');
      const e = (await ship(io, { url: api.url }, { mode: 'production', force: false }).then(() => undefined, (x: unknown) => x)) as (Error & { exitCode: number }) | undefined;
      writeFileSync(stateFile(dir), state);
      return { e, err, asked, sent };
    };

    test('согласие на вопрос по списку из предпросмотра: одна загрузка с его отпечатком', async () => {
      const data = { version: 7, hash: 'h1', items, migrations: plan.migrations, warnings: [], queue: [], affected: [] };
      const { e, err, asked, sent } = await answered([{ data: plan }, { data }]);
      expect(e).toBeUndefined();
      expect(asked).toHaveLength(1);
      expect(sent.map(({ preview, approve }) => ({ preview, approve }))).toEqual([{ preview: true }, { approve: 'h1' }]);
      expect(err).toContain('НОВОЕ Отправка сообщений');
      expect(err.indexOf('Таблица notes создана')).toBeLessThan(err.indexOf('✔ Загрузка      версия 7'));
      expect(err.match(/База  /g)).toHaveLength(1);
      // применилось не то, что обещал предпросмотр: итог печатается ещё раз
      const other = await answered([{ data: plan }, { data: { ...data, migrations: [] } }]);
      expect(other.err).toMatch(/✔ Загрузка      версия 7 .*\n  ✔ База          без изменений\n/);
    });

    test('отказ загрузки после согласия объясняется так же, как до него', async () => {
      const refused = { code: 422, validation_code: 'migration_blocked', payload: { problems: ['tasks.text: 2 документа без значения'] } };
      const details = { code: 409, validation_code: 'consent_required', payload: { hash: 'h1', items } };
      const { entries: _e, diff: _d, ...brief } = plan;
      for (const answers of [[{ data: plan }, refused], [{ data: brief }, details, refused]]) {
        const { e, err, asked } = await answered(answers);
        expect(asked).toHaveLength(1);
        expect(err).toContain('НОВОЕ Отправка сообщений');
        expect(e!.exitCode).toBe(6);
        expect(e!.message).toContain('· tasks.text: 2 документа без значения');
      }
    });

    test('с --json вопросов нет: ни о правах, ни об обновлении SDK', async () => {
      const { main } = (await import(join(dirname(bin), 'main.js'))) as { main: (argv: string[], io: unknown) => Promise<number> };
      const cases = [{ status: 'consent_required', exitCode: 4, answer: { data: plan } }, { status: 'failed', exitCode: 5 }];
      for (const { status, exitCode, answer } of cases) {
        const asked: string[] = [];
        let out = '';
        const io = {
          cwd: dir, env: { NO_COLOR: '1', PACHCA_API_URL: api.url }, tty: true, outTty: true, err: () => {}, out: (t: string) => void (out += t),
          ask: async (q: string) => (asked.push(q), 'да'),
          run: (command: string) => (asked.push(command), { status: 0 }),
          exec: async (_: string, args: string[]) => {
            const ok = { status: 0, stderr: '', missing: false };
            if (args[0] === '--version') return { ...ok, stdout: '@pachca/cli/0.0.0 x\n' };
            if (args[1] === 'GET') return { ...ok, stdout: '{"data":[]}' };
            return answer ? { ...ok, stdout: JSON.stringify(answer) } : { ...ok, status: 1, stdout: '', stderr: JSON.stringify({ error: 'отказ', code: 409, validation_code: 'sdk_outdated' }) };
          },
        };
        expect(await main(['ship', '--json'], io)).toBe(exitCode);
        expect(asked).toEqual([]);
        expect(JSON.parse(out)).toMatchObject({ status, exitCode });
      }
    });
  });

  test('проверка не прошла: приложение не создаётся, ошибка tsc видна', async () => {
    const broken = copy('tasks', 'cli-broken');
    writeFileSync(join(broken, 'server', 'oops.ts'), 'export const x: number = "строка";\n');
    const before = api.apps.size;
    const r = await run(['ship'], { cwd: broken });
    expect(r.code).toBe(3);
    expect(r.stderr).toContain('Проверка не прошла');
    expect(r.stderr).toContain('oops.ts');
    expect(api.apps.size).toBe(before);
    expect((await run(['check'], { cwd: broken })).code).toBe(3);
    const json = await run(['ship', '--json'], { cwd: broken });
    expect(json.code).toBe(3);
    expect(JSON.parse(json.stdout)).toMatchObject({
      status: 'failed', exitCode: 3, app: null, items: null, error: { code: null, message: expect.stringContaining('Проверка не прошла'), problems: expect.arrayContaining([expect.stringContaining('oops.ts')]) },
    });
  });
});

describe('создание приложения', () => {
  let folder: string;
  const ship = (...args: string[]) => run(['ship', ...args], { cwd: folder });
  beforeAll(() => {
    folder = copy('tasks', 'cli-create');
  });

  test('отказ в создании: записи о приложении не остаётся', async () => {
    api.create = 'invalid';
    const r = await ship();
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Название слишком большой длины');
    expect(stateOf(folder)).toEqual({});
  });

  test('ответ потерялся: id записан с пометкой, остальные команды просят повторить, повтор не создаёт второе', async () => {
    const before = api.apps.size;
    api.create = 'lost';
    const r = await ship('--profile', 'admin', '--name', 'Мои задачи');
    expect(r.code).toBe(8);
    expect(r.stderr).toContain("npx pachca-app ship --name 'Мои задачи' --profile admin. Второе приложение не появится");
    const { id } = stateOf(folder).production!;
    expect(stateOf(folder)).toEqual({ production: { id, version: 0, pending: true } });
    const logs = await run(['logs', '--profile', 'admin'], { cwd: folder });
    expect(logs.code).toBe(1);
    expect(logs.stderr).toContain('Создание приложения не подтверждено, ответ Пачки не пришёл: повторите npx pachca-app ship --profile admin');
    expect((await ship()).code).toBe(4);
    expect(creates().slice(-2).map((c) => c.body!.id)).toEqual([id, id]);
    expect(api.apps.size).toBe(before + 1);
    expect(stateOf(folder)).toEqual({ production: { id, version: 0 } });
  });

  test('запрос не дошёл: повтор создаёт приложение с тем же id', async () => {
    api.create = 'unreachable';
    expect((await ship('--mode', 'staging')).code).toBe(8);
    const { id } = stateOf(folder).staging!;
    expect(api.apps.has(id)).toBe(false);
    expect((await ship('--mode', 'staging')).code).toBe(4);
    expect(api.apps.has(id)).toBe(true);
    expect(stateOf(folder).staging).toEqual({ id, version: 0 });
  });

  test('приложение создано под другим входом: второе не создаётся, пометка остаётся', async () => {
    api.create = 'lost';
    await ship('--mode', 'other');
    const pending = stateOf(folder).other!;
    const before = api.apps.size;
    for (const [status, code, message] of [[403, 'not_authorized', 'Нет доступа к приложению'], [404, 'not_found', 'Не найдено']] as const) {
      api.hidden = { status, code, message };
      const r = await ship('--mode', 'other');
      expect(r.code).toBe(1);
      expect(r.stderr).toContain(message);
      expect(r.stderr).toContain(`Приложение ${pending.id} создано под другим входом CLI Пачки`);
    }
    api.hidden = undefined;
    expect(stateOf(folder).other).toEqual(pending);
    expect(api.apps.size).toBe(before);
  });

  test('отказ во входе на повторе пометку не снимает', async () => {
    const pending = stateOf(folder).other!;
    api.create = 'denied';
    const r = await ship('--mode', 'other');
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Токен отозван');
    expect(stateOf(folder).other).toEqual(pending);
    api.create = 'denied';
    await ship('--mode', 'fresh');
    expect(stateOf(folder)).not.toHaveProperty('fresh');
  });

  test('400 на повторе: пометка снимается, только если приложения и правда нет', async () => {
    api.create = 'lost';
    await ship('--mode', 'again');
    const pending = stateOf(folder).again!;
    const before = api.apps.size;
    api.create = 'broken';
    api.hidden = { status: 502, code: 'service_unavailable', message: 'Платформа приложений недоступна' };
    const unknown = await ship('--mode', 'again');
    api.hidden = undefined;
    expect(unknown.stderr).toContain('Deadlock found');
    expect(stateOf(folder).again).toEqual(pending);
    api.create = 'broken';
    expect((await ship('--mode', 'again')).code).toBe(4);
    expect(stateOf(folder).again).toEqual({ id: pending.id, version: 0 });
    expect(api.apps.size).toBe(before);
    api.create = 'unreachable';
    await ship('--mode', 'never');
    expect(stateOf(folder).never).toMatchObject({ pending: true });
    api.create = 'broken';
    const absent = await ship('--mode', 'never');
    expect(absent.code).toBe(1);
    expect(absent.stderr).toContain('Deadlock found');
    expect(stateOf(folder)).not.toHaveProperty('never');
  });

  test('503 при создании: приложение не создано, текст ответа без совета повторить', async () => {
    api.create = 'unset';
    const r = await ship('--mode', 'unset');
    expect(r.code).toBe(8);
    expect(r.stderr).toContain('Платформа приложений не настроена');
    expect(r.stderr).not.toContain('могло создаться');
    expect(stateOf(folder)).not.toHaveProperty('unset');
  });

  test('исходники больше предела: приложение не создаётся', async () => {
    const big = copy('tasks', 'cli-big');
    mkdirSync(join(big, 'public'), { recursive: true });
    writeFileSync(join(big, 'public/v.bin'), Buffer.alloc(6 << 20, 1));
    const before = creates().length;
    const r = await run(['ship'], { cwd: big });
    expect(r.code).toBe(3);
    expect(r.stderr).toContain('исходники больше 5 МБ');
    expect(creates()).toHaveLength(before);
    expect(stateOf(big)).toEqual({});
  });
});

describe('папка занята', () => {
  let folder: string;
  let lock: string;
  beforeAll(() => {
    folder = copy('tasks', 'cli-locked');
    mkdirSync(join(folder, '_generated'));
    lock = join(folder, '_generated', '.lock');
  });

  test.each(['check', 'build', 'ship'])('%s: в папке работает другой процесс, понятный отказ', async (command) => {
    writeFileSync(lock, String(process.pid));
    const r = await run([command], { cwd: folder });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(`В этой папке уже работает pachca-app (процесс ${process.pid}). Дождитесь его и повторите команду`);
    expect(existsSync(join(folder, 'dist'))).toBe(false);
    expect(readFileSync(lock, 'utf8')).toBe(String(process.pid));
  });

  test('замок прерванной команды не мешает, после команды его нет', async () => {
    const { pid } = spawnSync(process.execPath, ['-e', '']);
    writeFileSync(lock, String(pid));
    expect((await run(['check'], { cwd: folder })).code).toBe(0);
    expect(existsSync(lock)).toBe(false);
  });

  test('две загрузки разом: одна проходит, вторая отказывает, .pachca-app.json цел', async () => {
    const codes = (await Promise.all([run(['ship'], { cwd: folder }), run(['ship', '--mode', 'staging'], { cwd: folder })])).map((r) => r.code);
    expect(codes.sort()).toEqual([1, 4]);
    expect(Object.keys(stateOf(folder))).toHaveLength(1);
    expect(readdirSync(folder).filter((f) => f.includes('.tmp'))).toEqual([]);
  });
});

test('предупреждения check: в выводе, код и загрузка прежние', async () => {
  const warned = copy('tasks', 'cli-warned');
  patch(warned, 'server/tasks.ts', 'return ok({ total: tasks.length,', 'void fetch("https://api.example.com");\n    return ok({ total: tasks.length,');
  const text = /^ +! server\/tasks\.ts:\d+: глобальный fetch на платформе не работает/m;
  const checked = await run(['check'], { cwd: warned });
  expect(checked.code).toBe(0);
  expect(checked.stderr).toMatch(text);
  const shipped = await run(['ship'], { cwd: warned });
  expect(shipped.code).toBe(4);
  expect(shipped.stderr).toMatch(text);
});

describe('повреждённый .pachca-app.json', () => {
  let folder: string;
  const file = () => readdirSync(folder).find((f) => f.startsWith('.pachca-app'))!;
  beforeAll(() => {
    folder = tmp('cli-corrupted');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const name = readdirSync(dir).find((n) => /^\.pachca-app\..+\.json$/.test(n))!;
    writeFileSync(join(folder, name), '<<<<<<< HEAD\n{}\n');
  });

  test('команда называет файл, а не падает', async () => {
    const r = await run(['logs'], { cwd: folder });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(`Файл ${file()} повреждён`);
    expect(r.stderr).not.toContain('SyntaxError');
  });

  test('pull в новую папку работает', async () => {
    const r = await run(['pull', 'new', '--app', stateOf(dir).production!.id], { cwd: folder });
    expect(r.stderr).toContain('Приложение записано рабочим');
    expect(r.code).toBe(0);
  });

  test('pull туда, где лежит файл: обычный отказ', async () => {
    writeFileSync(join(folder, 'schema.ts'), '');
    const r = await run(['pull', 'schema.ts', '--app', stateOf(dir).production!.id], { cwd: folder });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('schema.ts это файл, скачайте в новую папку');
    expect(r.stderr).not.toContain('ENOTDIR');
  });
});

describe('команды приложения папки', () => {
  test('build: склонения, служебная таблица не в счёте', async () => {
    const r = await run(['build']);
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/Сборка dist: \d+ функци[яий]+, 1 таблица, режим production/);
  });

  test('pull: исходники текущей версии в новую папку', async () => {
    const id = stateOf(dir).production!.id;
    const into = tmp('cli-pulled');
    const r = await run(['pull', into, '--app', id]);
    expect(r.code).toBe(0);
    expect(readFileSync(join(into, 'schema.ts'), 'utf8')).toBe(readFileSync(join(dir, 'schema.ts'), 'utf8'));
    expect(JSON.parse(readFileSync(join(into, 'tsconfig.json'), 'utf8')).compilerOptions.strict).toBe(true);
    expect(JSON.parse(readFileSync(join(into, 'server/tsconfig.json'), 'utf8')).compilerOptions.lib).not.toContain('DOM');
    expect(stateOf(into)).toEqual({ production: { id, version: 6 } });
    expect(r.stderr).toContain('Приложение записано рабочим (режим production). Копию скачивают по её id: --app <id копии> --mode <режим>');
    expect((await run(['pull', into, '--app', id])).stderr).toContain('не пустая');
  });

  test('pull копии: режим из папки, --mode важнее', async () => {
    const { id } = stateOf(dir).staging!;
    const copied = tmp('cli-pulled-copy');
    const r = await run(['pull', copied, '--app', id, '--profile', 'admin']);
    expect(r.code).toBe(0);
    expect(stateOf(copied)).toEqual({ staging: { id, version: 1 } });
    expect(r.stderr).toContain('Приложение записано копией режима staging: загружайте её npx pachca-app ship --mode staging --profile admin');
    expect(r.stderr).toMatch(/Версия 1, \d+ файл(а|ов)? в /);
    const other = tmp('cli-pulled-other');
    await run(['pull', other, '--app', id, '--mode', 'production']);
    expect(stateOf(other)).toEqual({ production: { id, version: 1 } });
  });

  test('конфликт у копии: подсказка pull с её режимом', async () => {
    const { id } = stateOf(dir).staging!;
    api.apps.get(id)!.version = 4;
    const r = await run(['ship', '--mode', 'staging']);
    api.apps.get(id)!.version = 1;
    expect(r.code).toBe(7);
    expect(r.stderr).toContain(`(npx pachca-app pull ../<папка> --app ${id} --mode staging)`);
  });

  test('pull без прав: про автора только у отказа по доступу', async () => {
    const { id } = stateOf(dir).production!;
    try {
      api.denied = { code: 'access_denied', message: 'Доступ запрещён' };
      const r = await run(['pull', tmp('cli-pulled-denied'), '--app', id]);
      expect(r.code).toBe(1);
      expect(r.stderr).toContain('403 Доступ запрещён');
      expect(r.stderr).not.toContain('автор');
    } finally {
      api.denied = undefined;
    }
  });

  test('logs: записи журнала от старых к новым', async () => {
    api.logs.push(
      { time: '2026-11-27T10:00:02Z', kind: 'fetch', text: 'GET https://api.example.com/b', allowed: false, reason: 'хоста нет в fetch функции' },
      { time: '2026-11-27T10:00:01Z', kind: 'platform', text: 'загружена версия 2', allowed: true },
      { time: '2026-11-27T10:00:00Z', kind: 'function', text: 'tasks.add', allowed: false, reason: '500' },
    );
    const r = await run(['logs', '-n', '10']);
    expect(r.code).toBe(0);
    expect(r.stdout.indexOf('tasks.add')).toBeLessThan(r.stdout.indexOf('api.example.com/b'));
    expect(r.stdout).toContain('хоста нет в fetch функции');
    expect(r.stdout).toContain('! платформа  загружена версия 2\n');
    expect(r.stdout.split('\n').filter(Boolean)).toHaveLength(3);
    expect(r.stderr).toContain('pachca-app logs');
    expect(r.stderr).not.toContain('tasks.add');
    expect(api.requests.at(-1)!.path).toMatch(/\/logs\?n=10$/);
  });

  test('logs: видно, чьи права проверены, через какое приложение и кто всё начал', async () => {
    const who = { initiator: '12', initiator_name: 'Мария Белова' };
    api.logs.unshift(
      { time: '2026-11-27T10:00:07Z', kind: 'pachca', text: 'user GET /chats', allowed: true, reason: '200', actor: '12', actor_name: 'Мария Белова', ...who },
      { time: '2026-11-27T10:00:06Z', kind: 'schedule', text: 'pause 5f1c', allowed: true, actor: '12' },
      { time: '2026-11-27T10:00:05Z', kind: 'api', text: 'sales.byRegion', allowed: true, actor: '77', via: 'crm1', via_name: 'Сделки', ...who },
    );
    const rows = (await run(['logs', '-n', '3'])).stdout.split('\n');
    api.logs.splice(0, 3);
    expect(rows[0]).toContain('sales.byRegion  [исполнитель 77, через Сделки, начал Мария Белова]');
    expect(rows[1]).toContain('расписание pause 5f1c  [исполнитель 12]');
    expect(rows[2]).toContain('200  [исполнитель Мария Белова]'); // начал он же, второй раз не назван
  });

  test('secret: значение из stdin, имена списком, удаление', async () => {
    expect((await run(['secret', 'set', 'ORDERS_SECRET'], { input: 'sk_test\n' })).code).toBe(0);
    expect(api.requests.at(-1)).toMatchObject({ method: 'PUT', body: { value: 'sk_test' } });
    expect((await run(['secret', 'list'])).stdout).toBe('ORDERS_SECRET\n');
    expect((await run(['secret', 'set', 'PEM_KEY'], { input: '-----BEGIN-----\nabc\n-----END-----\n' })).code).toBe(0);
    expect(api.requests.at(-1)).toMatchObject({ body: { value: '-----BEGIN-----\nabc\n-----END-----' } });
    expect((await run(['secret', 'set', 'EMPTY_KEY'], { input: '' })).code).not.toBe(0);
    expect((await run(['secret', 'list'])).stdout).toBe('ORDERS_SECRET\nPEM_KEY\tне объявлен в текущей версии\n');
    expect((await run(['secret', 'rm', 'PEM_KEY'])).code).toBe(0);
    expect((await run(['secret', 'rm', 'ORDERS_SECRET'])).code).toBe(0);
    expect((await run(['secret', 'list'])).stdout).toBe('ORDERS_SECRET\tне задан\n');
    expect((await run(['secret', 'set', 'crm'])).code).toBe(2);
  });

  test('logs -f: записи идут по мере появления, закрытый читатель завершает команду', async () => {
    const child = spawn(process.execPath, [bin, 'logs', '-f'], { cwd: dir, env: envOf() as NodeJS.ProcessEnv });
    const done = new Promise<number | null>((r) => child.on('close', r));
    const stop = setTimeout(() => child.kill('SIGKILL'), 20_000);
    let err = '';
    child.stderr.on('data', (c: Buffer) => (err += String(c)));
    await new Promise<void>((r) => child.stdout.once('data', () => r()));
    child.stdout.destroy();
    api.logs.unshift({ time: '2026-11-27T10:00:03Z', kind: 'function', text: 'tasks.late', allowed: true });
    expect(await done).toBe(0);
    clearTimeout(stop);
    expect(err).not.toContain('EPIPE');
  });

  test('secret: имя и подкоманда проверяются раньше приложения папки', async () => {
    const empty = tmp('cli-home');
    expect((await run(['secret', 'set', 'crm'], { cwd: empty })).code).toBe(2);
    expect((await run(['secret', 'add', 'CRM_KEY'], { cwd: empty })).code).toBe(2);
    expect((await run(['secret', 'set', 'CRM_KEY'], { cwd: empty })).stderr).toContain('ещё не загружалась');
  });

  test('edit: показ в списке без новой версии', async () => {
    const r = await run(['edit', '--listed', '--icon', '✅']);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain(', в списке приложений');
    const off = await run(['edit', '--no-listed']);
    expect(off.code).toBe(0);
    expect(off.stderr).toContain('не в списке приложений');
    expect((await run(['edit', '--listed', '--no-listed'])).code).toBe(2);
    expect((await run(['edit', '--listed=yes'])).code).toBe(2);
  });

  test('delete без терминала ничего не удаляет и просит человека', async () => {
    const state = stateOf(dir);
    const r = await run(['delete', '--mode', 'staging']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('подтверждает человек в своём терминале: npx pachca-app delete --mode staging');
    expect(api.apps.has(state.staging!.id)).toBe(true);
    expect(api.requests.some((q) => q.method === 'DELETE' && !q.path.includes('/secrets/'))).toBe(false);
    const other = await run(['delete', '--app', state.staging!.id, '--profile', 'admin']);
    expect(other.stderr).toContain(`npx pachca-app delete --app ${state.staging!.id} --profile admin. `);
    expect((await run(['delete', '--confirm', state.production!.id])).code).toBe(2);
  });

  test('папка без загрузки: команда объясняет, что сначала ship', async () => {
    const r = await run(['logs'], { cwd: tmp('cli-home') });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('ещё не загружалась: сначала npx pachca-app ship, или');
  });
});

describe('вход через CLI Пачки', () => {
  test('CLI не установлен: как поставить и войти', async () => {
    const r = await run(['logs'], { env: { PATH: tmp('cli-empty-path') } });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('npm install -g @pachca/cli');
    expect(r.stderr).toContain('pachca auth login');
  });

  test('в CLI нет входа: как войти, приложение не создаётся', async () => {
    const before = api.apps.size;
    const r = await run(['ship'], { env: { XDG_CONFIG_HOME: tmp('cli-nobody') } });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Нет входа в CLI Пачки');
    expect(r.stderr).not.toContain('Проверка');
    expect(api.apps.size).toBe(before);
  });

  test('токен из PACHCA_TOKEN передаёт CLI сам; чужой токен не подходит', async () => {
    const r = await run(['secret', 'list'], { env: { PACHCA_TOKEN: 'bad' } });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('pachca auth login');
    expect((await run(['secret', 'list'], { env: { PACHCA_TOKEN: TOKEN, XDG_CONFIG_HOME: tmp('cli-nobody') } })).code).toBe(0);
  });

  test('login и --token больше нет', async () => {
    expect((await run(['login'])).code).toBe(2);
    expect((await run(['logs', '--token', TOKEN])).code).toBe(2);
  });
});

test('неизвестная команда и флаг: код 2 и справка', async () => {
  expect((await run(['deploy'])).code).toBe(2);
  const r = await run(['ship', '--approve']);
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('--approve-consent-screen');
});
