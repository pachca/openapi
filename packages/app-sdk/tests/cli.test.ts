import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { ApiError, call, DEFAULT_API, resolveApi } from '../src/cli/api.ts';
import { bot, botsAfterCheck, botsAfterShip, botsBeforeShip } from '../src/cli/bots.ts';
import { cliSetupHint, type RunSync } from '../src/cli/setup.ts';
import { connector, consentFile, noticeSecrets, remove, secret } from '../src/cli/commands.ts';
import { CliError, type ExecResult, type Io } from '../src/cli/io.ts';
import { main } from '../src/cli/main.ts';
import { eventLine, SPACE_COLOR_ERROR, spaceColor } from '../src/cli/preview.ts';
import { shipReport } from '../src/cli/report.ts';
import { saveState } from '../src/cli/state.ts';
import { command, plural, quote } from '../src/cli/text.ts';
import { compareVersions, installCommand, noticeNewer, SdkOutdated, updateAndRerun } from '../src/cli/update.ts';

type Call = { command: string; args: string[]; env?: Record<string, string>; input?: string };

function fakeIo(
  opts: {
    tty?: boolean;
    answers?: string[];
    run?: (c: Call) => { status?: number | null };
    exec?: (c: Call) => Partial<ExecResult>;
    fetch?: (url: string) => Response;
    env?: Record<string, string>;
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-app-'));
  const calls: Call[] = [];
  const execs: Call[] = [];
  const answers = [...(opts.answers ?? [])];
  let err = '';
  let out = '';
  const io: Io = {
    cwd: dir,
    env: { HOME: dir, ...opts.env },
    tty: opts.tty ?? false,
    outTty: false,
    err: (t) => void (err += t),
    out: (t) => void (out += t),
    ask: async () => answers.shift() ?? '',
    run: (command, args, o) => {
      const c = { command, args, env: o?.env };
      calls.push(c);
      return { status: 0, ...opts.run?.(c) };
    },
    exec: async (command, args, o) => {
      const c = { command, args, env: o?.env, input: o?.input };
      execs.push(c);
      return { status: 0, stdout: '', stderr: '', missing: false, ...opts.exec?.(c) };
    },
    fetch: async (url) => (opts.fetch ?? (() => new Response('{}')))(String(url)),
    sleep: async () => {},
  };
  return { io, dir, calls, execs, err: () => err, out: () => out };
}

const api = { url: DEFAULT_API };
const cliError = (body: object) => ({ status: 1, stderr: `${JSON.stringify(body)}\n` });

describe('CLI Пачки', () => {
  test('не установлен: как поставить и войти', async () => {
    const { io } = fakeIo({ exec: () => ({ missing: true, status: null }) });
    const e = await resolveApi(io, {}).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(CliError);
    expect((e as Error).message).toContain('npm install -g @pachca/cli');
    expect((e as Error).message).toContain('pachca auth login');
  });

  test('старый CLI: обновить; CLI из репозитория (0.0.0) подходит', async () => {
    const old = fakeIo({ exec: () => ({ stdout: '@pachca/cli/2026.11.7 darwin-arm64 node-v22.14.0\n' }) });
    await expect(resolveApi(old.io, {})).rejects.toThrow('pachca upgrade');
    const dev = fakeIo({ exec: () => ({ stdout: '@pachca/cli/0.0.0 darwin-arm64 node-v22.14.0\n' }), env: { PACHCA_API_URL: 'http://127.0.0.1:9/api/' } });
    expect(await resolveApi(dev.io, { profile: 'work' })).toEqual({ url: 'http://127.0.0.1:9/api', profile: 'work' });
  });

  test('подсказка create-app: поставить, обновить, войти или ничего', () => {
    const cli = (version: { stdout?: string; missing?: boolean }, logged = true): RunSync => (_, args) =>
      args[0] === '--version' ? { status: 0, stdout: '', missing: false, ...version } : { status: logged ? 0 : 1, stdout: '', missing: false };
    expect(cliSetupHint(cli({ missing: true }))).toContain('npm install -g @pachca/cli');
    expect(cliSetupHint(cli({ stdout: '@pachca/cli/2026.11.7 darwin-arm64\n' }))).toContain('устарел, нужен');
    expect(cliSetupHint(cli({ stdout: '@pachca/cli/2026.12.0 darwin-arm64\n' }, false))).toContain('pachca auth login');
    expect(cliSetupHint(cli({ stdout: '@pachca/cli/2026.12.0 darwin-arm64\n' }))).toBe('');
  });

  test('запрос: метод, путь, параметры, тело в stdin, профиль; ответ без обёртки data', async () => {
    const { io, execs } = fakeIo({ exec: () => ({ stdout: '{"data":{"version":3}}\n' }) });
    expect(await call(io, { url: 'http://local/api', profile: 'work' }, 'POST', '/apps/x/versions', { code: 'c' })).toEqual({ version: 3 });
    expect(execs[0]).toEqual({
      command: 'pachca',
      args: ['api', 'POST', '/apps/x/versions', '-o', 'json', '--no-input', '--input', '-', '--profile', 'work'],
      env: { PACHCA_API_URL: 'http://local/api' },
      input: '{"code":"c"}',
    });
    await call(io, api, 'GET', '/apps/x/logs?n=10');
    expect(execs[1]!.args).toEqual(['api', 'GET', '/apps/x/logs', '-o', 'json', '--no-input', '--query', 'n=10']);
    expect(execs[1]!.env).toBeUndefined();
  });

  test('пустой ответ (204) это undefined', async () => {
    const { io } = fakeIo({ exec: () => ({ stdout: 'null\n' }) });
    expect(await call(io, api, 'DELETE', '/apps/x')).toBeUndefined();
  });

  test('отказ API: код и payload для version_conflict и consent_required', async () => {
    const { io } = fakeIo({ exec: () => cliError({ error: 'system: Версия не та', code: 409, type: 'PACHCA_API_ERROR', validation_code: 'version_conflict', payload: { version: 5 } }) });
    const e = (await call(io, api, 'POST', '/apps/x/versions', {}).catch((x: unknown) => x)) as ApiError;
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 409, code: 'version_conflict', payload: { version: 5 } });
  });

  test('нет входа или прав: как войти', async () => {
    const none = fakeIo({ exec: () => cliError({ error: 'Token not found', type: 'PACHCA_AUTH_ERROR', code: null, hint: 'pachca auth login' }) });
    await expect(call(none.io, api, 'GET', '/apps')).rejects.toThrow('Нет входа в CLI Пачки');
    const scope = fakeIo({ exec: () => cliError({ error: 'insufficient_scope', type: 'PACHCA_SCOPE_ERROR', code: 403, scope: 'apps:read' }) });
    await expect(call(scope.io, api, 'GET', '/apps')).rejects.toThrow('нет прав apps:read и apps:write');
    // Владелец без раздела «Приложения» входит по кругу: текст называет раздел и где его включают
    await expect(call(scope.io, api, 'GET', '/apps')).rejects.toThrow('пространству не включён раздел «Приложения». Его включают по запросу на https://pachca.com/custom-apps');
    const role = fakeIo({ exec: () => cliError({ error: 'The current user role does not allow this action', message: 'role_forbidden', type: 'PACHCA_AUTH_ERROR', code: 403 }) });
    const e = (await call(role.io, api, 'GET', '/apps').catch((x: unknown) => x)) as Error;
    expect(e.message).toContain('Приложениями управляют владелец и администраторы пространства');
    expect(e.message).not.toContain('нет прав apps:read');
  });

  test('403 с кодом: not_authorized у приложений это отказ по роли, иначе текст ответа', async () => {
    const refused = async (path: string, code: string, error: string) => {
      const { io } = fakeIo({ exec: () => cliError({ error: `system: ${error}`, field: 'system', code: 403, type: 'PACHCA_API_ERROR', validation_code: code }) });
      return (await call(io, api, 'GET', path).catch((x: unknown) => x)) as ApiError;
    };
    const one = await refused('/apps/k3x9q2m7a1bz/logs', 'not_authorized', 'Действие запрещено');
    expect(one).toMatchObject({ status: 403, code: 'not_authorized', text: 'Действие запрещено' });
    expect(one.message).toMatch(/^GET \/apps\/k3x9q2m7a1bz\/logs: Действие запрещено\. Приложениями управляют владелец и администраторы пространства\./);
    expect(one.message).not.toContain('автор');
    const denied = await refused('/apps/k3x9q2m7a1bz', 'access_denied', 'Доступ запрещён');
    expect(denied).toMatchObject({ status: 403, code: 'access_denied', message: 'GET /apps/k3x9q2m7a1bz: 403 Доступ запрещён' });
    const role = await refused('/apps', 'not_authorized', 'Действие запрещено');
    expect(role).toMatchObject({ status: 403, code: 'not_authorized', text: 'Действие запрещено' });
    expect(role.message).toMatch(/^GET \/apps: Действие запрещено\. Приложениями управляют владелец и администраторы пространства\. Войдите под ними: pachca auth login/);
  });

  test('несколько ошибок в ответе: все тексты и код первой', async () => {
    const { io } = fakeIo({
      exec: () => cliError({ error: 'Validation failed', code: 400, type: 'PACHCA_API_ERROR', errors: [{ message: 'Id уже существует', code: 'taken' }, { message: 'Название длинное', code: 'too_long' }] }),
    });
    const e = (await call(io, api, 'POST', '/apps', {}).catch((x: unknown) => x)) as ApiError;
    expect(e).toMatchObject({ status: 400, code: 'taken', text: 'Id уже существует, Название длинное' });
  });
});

describe('тексты', () => {
  test('команда: все флаги запуска, значения с пробелами и кавычками в кавычках', () => {
    expect(command('ship')).toBe('npx pachca-app ship');
    expect(command('ship', { mode: 'production', app: 'k3x9q2m7a1bz' })).toBe('npx pachca-app ship --app k3x9q2m7a1bz');
    expect(command('ship', { name: 'Мои задачи', mode: 'staging', approve: 'h1', force: true, profile: 'work', app: 'k3x9q2m7a1bz' })).toBe(
      `npx pachca-app ship --approve-consent-screen h1 --name ${quote('Мои задачи')} --app k3x9q2m7a1bz --mode staging --force --profile work`,
    );
    expect(command('ship', { name: '-x' })).toBe('npx pachca-app ship --name=-x');
    expect(command('ship', { approve: 'k3x9q2m7a1bz:h1', json: true, html: 'мой отчёт.html' })).toBe(
      "npx pachca-app ship --approve-consent-screen k3x9q2m7a1bz:h1 --json --html 'мой отчёт.html'",
    );
    expect(quote('Мои задачи', 'linux')).toBe("'Мои задачи'");
    expect(quote("it's $HOME", 'linux')).toBe("'it'\\''s $HOME'");
    expect(quote('Мои "задачи"', 'win32')).toBe('"Мои \\"задачи\\""');
    expect(quote('Задачи', 'linux')).toBe('Задачи');
    expect(quote('', 'linux')).toBe("''");
    expect(quote('=Отчёты', 'darwin')).toBe("'=Отчёты'");
    expect(quote('a=b', 'darwin')).toBe('a=b');
  });

  test('склонения', () => {
    const file = (n: number) => plural(n, 'файл', 'файла', 'файлов');
    expect([1, 2, 5, 11, 21, 104].map(file)).toEqual(['1 файл', '2 файла', '5 файлов', '11 файлов', '21 файл', '104 файла']);
  });
});

describe('свежесть SDK', () => {
  test('сравнение CalVer с предрелизом', () => {
    expect(compareVersions('2026.12.1', '2026.12.0')).toBeGreaterThan(0);
    expect(compareVersions('2026.12.0', '2026.9.5')).toBeGreaterThan(0);
    expect(compareVersions('2026.12.1-beta.1', '2026.12.1')).toBeLessThan(0);
    expect(compareVersions('2026.12.1-beta.10', '2026.12.1-beta.2')).toBeGreaterThan(0);
    expect(compareVersions('2026.12.1', '2026.12.1')).toBe(0);
  });

  const registry = (tags: Record<string, string>) => () => new Response(JSON.stringify(tags));

  const outdated = new SdkOutdated('Приложение собрано на @pachca/app-sdk 2026.12.1, платформа принимает версии не ниже 2026.12.2');

  test('отказ платформы без терминала: команда обновления и остановка', async () => {
    const { io, dir, calls } = fakeIo();
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { '@pachca/app-sdk': '2026.12.1', '@pachca/app-react': '2026.12.1' } }));
    const e = await updateAndRerun(io, outdated, ['ship', '--mode', 'staging', '--name', 'Мои задачи', '--force']).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(CliError);
    expect((e as Error).message).toContain(`\n  npx pachca-app ship --mode staging --name ${quote('Мои задачи')} --force`);
    expect((e as Error).message).toContain('не ниже 2026.12.2');
    expect((e as Error).message).toContain('npm install @pachca/app-sdk@latest @pachca/app-react@latest');
    expect(calls).toEqual([]);
  });

  test('отказ платформы в терминале: ставит последнюю версию менеджером папки и загружает заново', async () => {
    const { io, dir, calls } = fakeIo({ tty: true, answers: [''] });
    writeFileSync(join(dir, 'bun.lock'), '');
    expect(await updateAndRerun(io, outdated, ['ship', '--mode', 'staging'])).toBe(0);
    expect(calls[0]).toMatchObject({ command: 'bun', args: ['add', '@pachca/app-sdk@latest'] });
    expect(calls[1]!.args.slice(-3)).toEqual(['ship', '--mode', 'staging']);
    expect(calls[1]!.env).toEqual({ PACHCA_APP_UPDATED: '1' });
  });

  test('после обновления второй отказ не обновляет снова', async () => {
    const { io, calls } = fakeIo({ tty: true, env: { PACHCA_APP_UPDATED: '1' } });
    await expect(updateAndRerun(io, outdated, ['ship'])).rejects.toThrow('npx pachca-app ship');
    expect(calls).toEqual([]);
  });

  test('новая версия в npm: предупреждение с командой обновления пакетов папки', async () => {
    const fresh = fakeIo({ fetch: registry({ latest: '2026.12.2' }) });
    await noticeNewer(fresh.io, '2026.12.1');
    expect(fresh.err()).toContain('Вышел @pachca/app-sdk 2026.12.2, в папке 2026.12.1. Обновите SDK: npm install @pachca/app-sdk@2026.12.2\n');
    const pair = fakeIo({ fetch: registry({ latest: '2026.12.2' }) });
    writeFileSync(join(pair.dir, 'package.json'), JSON.stringify({ dependencies: { '@pachca/app-sdk': '2026.12.1', '@pachca/app-react': '2026.12.1' } }));
    writeFileSync(join(pair.dir, 'bun.lock'), '');
    await noticeNewer(pair.io, '2026.12.1');
    expect(pair.err()).toContain('Обновите оба пакета: bun add @pachca/app-sdk@2026.12.2 @pachca/app-react@2026.12.2\n');
    const beta = fakeIo({ fetch: registry({ latest: '2026.12.1', next: '2026.12.2-beta.3' }) });
    await noticeNewer(beta.io, '2026.12.2-beta.1');
    expect(beta.err()).toContain('npm install @pachca/app-sdk@2026.12.2-beta.3');
    const same = fakeIo({ fetch: registry({ latest: '2026.12.1', next: '2026.12.2-beta.3' }) });
    await noticeNewer(same.io, '2026.12.1');
    expect(same.err()).toBe('');
    const down = fakeIo({ fetch: () => new Response('', { status: 503 }) });
    await noticeNewer(down.io, '2026.12.1');
    expect(down.err()).toContain('проверка пропущена');
    await noticeNewer(fakeIo({ fetch: () => { throw new Error('не должен спрашивать npm'); } }).io, '0.0.0');
  });

  test('ship тоже пишет о новой версии, до обращения к Пачке', async () => {
    vi.resetModules();
    vi.doMock('../src/build/index.ts', async (original) => ({ ...(await original<object>()), SDK_VERSION: '2026.12.1' }));
    try {
      const { main: released } = await import('../src/cli/main.ts');
      const { io, err } = fakeIo({ fetch: registry({ latest: '2026.12.2' }), exec: () => ({ missing: true, status: null }) });
      expect(await released(['ship'], io)).toBe(1);
      const notice = err().indexOf('Вышел @pachca/app-sdk 2026.12.2, в папке 2026.12.1. Обновите SDK: npm install @pachca/app-sdk@2026.12.2');
      expect(notice).toBeGreaterThan(-1);
      expect(err().indexOf('CLI Пачки не установлен')).toBeGreaterThan(notice);
    } finally {
      vi.doUnmock('../src/build/index.ts');
      vi.resetModules();
    }
  });

  test('менеджер пакетов по lock-файлу', () => {
    const { dir } = fakeIo();
    expect(installCommand(dir, ['a@1'])).toEqual(['npm', ['install', 'a@1']]);
    writeFileSync(join(dir, 'pnpm-lock.yaml'), '');
    expect(installCommand(dir, ['a@1'])).toEqual(['pnpm', ['add', 'a@1']]);
  });
});

test('.pachca-app.json пишется через временный файл: прерванная запись прежнего не испортит', () => {
  const { dir } = fakeIo();
  const file = join(dir, '.pachca-app.json');
  saveState(dir, DEFAULT_API, 'production', 'k3x9q2m7a1bz', 1);
  const before = statSync(file).ino;
  saveState(dir, DEFAULT_API, 'staging', 'p7d2w8n4c6tx', 1);
  expect(statSync(file).ino).not.toBe(before);
  expect(readdirSync(dir)).toEqual(['.pachca-app.json']);
  expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')))).toEqual(['production', 'staging']);
});

describe('ship --json и --html', () => {
  const npm = () => new Response('{"latest":"0.0.0"}');

  test('нет CLI Пачки: отчёт об ошибке в stdout, текст в stderr, код прежний', async () => {
    const f = fakeIo({ fetch: npm, tty: true, exec: () => ({ missing: true, status: null }) });
    expect(await main(['ship', '--json', '--mode', 'staging'], f.io)).toBe(1);
    expect(JSON.parse(f.out())).toEqual({
      status: 'failed', exitCode: 1, mode: 'staging', app: null, web: null, version: null, items: null, entries: null, diff: null, migrations: null,
      bots: null, warnings: [], approve: null, command: null, html: null, error: { code: null, message: expect.stringContaining('CLI Пачки не установлен'), problems: [] },
    });
    expect(f.err()).toContain('CLI Пачки не установлен');
  });

  test('отказ Пачки: код отказа в error, Пачка не отвечает: код выхода 8', async () => {
    const answers = [
      cliError({ error: 'system: Версия не та', field: 'system', code: 422, type: 'PACHCA_API_ERROR', validation_code: 'invalid' }),
      cliError({ error: 'нет ответа', type: 'PACHCA_TIMEOUT_ERROR', code: null }),
    ];
    for (const [exitCode, code] of [[1, 'invalid'], [8, null]] as const) {
      const f = fakeIo({ fetch: npm, exec: (c) => (c.args[0] === '--version' ? { stdout: '@pachca/cli/0.0.0 x\n' } : answers.shift()!) });
      expect(await main(['ship', '--json'], f.io)).toBe(exitCode);
      expect(JSON.parse(f.out())).toMatchObject({ status: 'failed', exitCode, error: { code } });
    }
  });

  test('только для ship: код 2, в stdout пусто', async () => {
    for (const argv of [['check', '--json'], ['logs', '--html', 'a.html']]) {
      const f = fakeIo({ fetch: npm });
      expect(await main(argv, f.io)).toBe(2);
      expect(f.out()).toBe('');
    }
  });

  test('--html не пишет среди файлов приложения: код 2 до обращения к Пачке', async () => {
    for (const file of ['', 'index.html', './Index.html', 'public/consent.html', 'src/consent.html', 'server/consent.html', 'schema.ts', 'out']) {
      const f = fakeIo({ fetch: npm });
      expect(await main(['ship', '--json', `--html=${file}`], f.io)).toBe(2);
      expect(f.err()).toContain('--html <файл>: укажите файл .html');
      expect(f.out()).toBe('');
      expect(f.execs).toEqual([]);
    }
    const { dir } = fakeIo();
    expect(consentFile(dir, 'consent.html')).toBe(join(dir, 'consent.html'));
    expect(consentFile(dir, 'out/index.html')).toBe(join(dir, 'out', 'index.html'));
    expect(consentFile(dir, '../public/consent.html')).toBe(join(dir, '..', 'public', 'consent.html'));
  });
});

describe('удаление', () => {
  const app = 'k3x9q2m7a1bz';
  const gone = () => cliError({ error: 'system: Не найдено', field: 'system', code: 404, type: 'PACHCA_API_ERROR', validation_code: 'not_found' });
  const setup = (answers: string[], exec: () => Partial<ExecResult> = () => ({ stdout: 'null\n' })) => {
    const f = fakeIo({ tty: true, answers, exec });
    writeFileSync(join(f.dir, '.pachca-app.json'), JSON.stringify({ production: { id: app, version: 3 } }));
    const deleted = () => f.execs.filter((c) => c.args[1] === 'DELETE').map((c) => c.args[2]);
    return { ...f, deleted, a: api };
  };

  test('человек вводит id приложения: удалено, папка его забыла', async () => {
    const { io, dir, deleted, a } = setup([app]);
    await remove(io, a, { mode: 'production' });
    expect(deleted()).toEqual([`/apps/${app}`]);
    expect(JSON.parse(readFileSync(join(dir, '.pachca-app.json'), 'utf8'))).toEqual({});
  });

  test('другой ответ отменяет удаление', async () => {
    const { io, deleted, a } = setup(['y']);
    await expect(remove(io, a, { mode: 'production' })).rejects.toThrow('отменено');
    expect(deleted()).toEqual([]);
  });

  test('повтор после потерянного ответа: приложения уже нет, запись стирается с согласия человека', async () => {
    const { io, dir, a, err } = setup([app, 'y'], gone);
    await remove(io, a, { mode: 'production' });
    expect(err()).toContain(`Приложения ${app} под этим входом нет`);
    expect(JSON.parse(readFileSync(join(dir, '.pachca-app.json'), 'utf8'))).toEqual({});
  });

  test('приложение не найдено, а человек не уверен, что оно удалено: запись остаётся', async () => {
    const { io, dir, a } = setup([app, ''], gone);
    await expect(remove(io, a, { mode: 'production' })).rejects.toThrow('404 Не найдено');
    expect(JSON.parse(readFileSync(join(dir, '.pachca-app.json'), 'utf8'))).toEqual({ production: { id: app, version: 3 } });
  });
});

const SPACE_ERROR = SPACE_COLOR_ERROR;
const cases = (JSON.parse(readFileSync(new URL('../contract/space-color/cases.json', import.meta.url), 'utf8')) as { cases: { name: string; css: string }[] }).cases;

describe('коннекторы', () => {
  const target = { mode: 'production', app: 'abc123def456' };
  const route = (execs: Call[]) => execs.map((c) => `${c.args[1]} ${c.args[2]}`);

  test('set: четыре значения уходят PUT, секрет вводится скрыто и не попадает в аргументы', async () => {
    const { io, execs, err } = fakeIo({ answers: ['https://s.example.com/oauth/authorize/', 'https://s.example.com/oauth/token/', 'cid', 'top-secret'] });
    await connector(io, api, target, 'set', 'sentry', {});
    expect(route(execs)).toEqual(['PUT /apps/abc123def456/connectors/sentry']);
    expect(JSON.parse(execs[0]!.input!)).toEqual({
      authorize_url: 'https://s.example.com/oauth/authorize/',
      token_url: 'https://s.example.com/oauth/token/',
      client_id: 'cid',
      client_secret: 'top-secret',
    });
    expect(execs[0]!.args.join(' ')).not.toContain('top-secret');
    expect(err()).toContain('Коннектор sentry настроен');
  });

  test('set: адреса и client id флагами, спрашивается только секрет; пустое значение отказ', async () => {
    const full = fakeIo({ answers: ['s'] });
    await connector(full.io, api, target, 'set', 'sentry', { authorizeUrl: 'https://a/', tokenUrl: 'https://t/', clientId: 'c' });
    expect(JSON.parse(full.execs[0]!.input!)).toMatchObject({ authorize_url: 'https://a/', token_url: 'https://t/', client_id: 'c', client_secret: 's' });

    const empty = fakeIo({ answers: [''] });
    await expect(connector(empty.io, api, target, 'set', 'sentry', { authorizeUrl: 'https://a/', tokenUrl: 'https://t/', clientId: 'c' })).rejects.toThrow('Нужны все четыре значения');
    expect(empty.execs).toEqual([]);
  });

  test('имя и подкоманда проверяются до запроса', async () => {
    const { io, execs } = fakeIo();
    await expect(connector(io, api, target, 'set', 'Sentry', {})).rejects.toThrow('Имя коннектора');
    await expect(connector(io, api, target, 'rm', undefined, {})).rejects.toThrow('Имя коннектора');
    await expect(connector(io, api, target, 'drop', 'sentry', {})).rejects.toThrow('connector: list, set ИМЯ или rm ИМЯ');
    expect(execs).toEqual([]);
  });

  test('rm: DELETE; list: статус каждого коннектора и адрес возврата', async () => {
    const del = fakeIo();
    await connector(del.io, api, target, 'rm', 'sentry', {});
    expect(route(del.execs)).toEqual(['DELETE /apps/abc123def456/connectors/sentry']);

    const out: string[] = [];
    const listed = fakeIo({
      exec: () => ({
        stdout: JSON.stringify({
          data: [
            { name: 'sentry', hosts: ['sentry.example.com'], scopes: ['org:read', 'project:read'], configured: true, enabled: true, redirect_uri: 'https://apps.example.com/_oauth/callback' },
            { name: 'jira', hosts: ['jira.example.com'], scopes: [], configured: false, enabled: true, redirect_uri: 'https://apps.example.com/_oauth/callback' },
          ],
        }),
      }),
    });
    listed.io.out = (t) => void out.push(t);
    await connector(listed.io, api, target, 'list', undefined, {});
    expect(out.join('')).toBe('sentry\tнастроен\tsentry.example.com\torg:read project:read\njira\tне настроен\tjira.example.com\n');
    expect(listed.err()).toContain('https://apps.example.com/_oauth/callback');
  });
});

describe('секреты: ссылка на настройки приложения', () => {
  const link = (app: string) => `в настройках приложения, вкладка «Секреты»: https://app.pachca.com/integrations/apps/${app}`;
  const local = { url: 'http://127.0.0.1:9/api' };
  const setup = (secrets: object[], answers: string[] = []) => {
    const out: string[] = [];
    const f = fakeIo({ answers, exec: (c) => ({ stdout: c.args[1] === 'GET' ? JSON.stringify({ data: secrets }) : 'null\n' }) });
    f.io.out = (t) => void out.push(t);
    saveState(f.dir, DEFAULT_API, 'production', 'prodapp00001', 3);
    saveState(f.dir, DEFAULT_API, 'staging', 'copyapp00001', 1);
    return { ...f, out: () => out.join('') };
  };
  const rows = [
    { name: 'CRM_KEY', declared: true, set: true },
    { name: 'GEO_KEY', declared: true, set: false },
    { name: 'OLD_KEY', declared: false, set: true },
  ];

  test('list: у рабочего приложения и копии ссылки разные, в stdout только список', async () => {
    const prod = setup(rows);
    await secret(prod.io, api, { mode: 'production' }, 'list', undefined);
    expect(prod.out()).toBe('CRM_KEY\nGEO_KEY\tне задан\nOLD_KEY\tне объявлен в текущей версии\n');
    expect(prod.err()).toBe(`  Задать или удалить секрет можно и ${link('prodapp00001')}\n`);
    const copy = setup(rows);
    await secret(copy.io, api, { mode: 'staging' }, 'list', undefined);
    expect(copy.err()).toContain(link('copyapp00001'));
    const none = setup([]);
    await secret(none.io, api, { mode: 'production' }, 'list', undefined);
    expect(none.err()).toBe('  Секретов нет. Настройки приложения: https://app.pachca.com/integrations/apps/prodapp00001\n');
  });

  test('set: ссылка после сохранения и в отказе на пустое значение', async () => {
    const saved = setup([], ['sk_test']);
    await secret(saved.io, api, { mode: 'staging' }, 'set', 'CRM_KEY');
    expect(saved.err()).toContain(`Посмотреть все секреты можно ${link('copyapp00001')}\n`);
    const empty = setup([], ['', '']);
    const refused = `Значение пустое. Ввести его можно и ${link('prodapp00001')}`;
    await expect(secret(empty.io, api, { mode: 'production' }, 'set', 'CRM_KEY')).rejects.toThrow(refused);
    await expect(secret(empty.io, api, { mode: 'production' }, 'set', 'MB_BASIC', true)).rejects.toThrow(refused);
    expect(empty.execs).toEqual([]);
  });

  test('после ship: незаданные секреты версии, команда на каждый с флагами запуска и ссылка', async () => {
    const one = setup(rows);
    await noticeSecrets(one.io, { ...api, profile: 'work' }, 'copyapp00001', { mode: 'staging' });
    expect(one.err()).toContain('! Не заданы секреты: GEO_KEY. ');
    expect(one.err()).toContain(`Задать:\n    npx pachca-app secret set GEO_KEY --mode staging --profile work\n    или ${link('copyapp00001')}\n`);
    // версия уже текущая: необязательный запрос не держит команду повторами и долгим сроком
    expect(one.execs[0]!.args.join(' ')).toContain('--timeout 10 --no-retry');
    const two = setup([...rows, { name: 'SIGN_KEY', declared: true, set: false }]);
    await noticeSecrets(two.io, api, 'prodapp00001', { mode: 'production' });
    expect(two.err()).toContain('! Не заданы секреты: GEO_KEY, SIGN_KEY. ');
    expect(two.err()).toContain(`Задать:\n    npx pachca-app secret set GEO_KEY\n    npx pachca-app secret set SIGN_KEY\n    или ${link('prodapp00001')}\n`);
  });

  test('после ship --json: та же подсказка в warnings отчёта, без пустой строки в конце', async () => {
    const { io, err } = setup(rows);
    const report = shipReport('staging');
    await noticeSecrets(io, api, 'copyapp00001', { mode: 'staging' }, {}, report);
    expect(report.warnings).toEqual([
      'Не заданы секреты: GEO_KEY. Без них запросы к сервисам не пройдут, а вебхуки не примут запросы. Задать:\n' +
        `    npx pachca-app secret set GEO_KEY --mode staging\n    или ${link('copyapp00001')}`,
    ]);
    expect(err()).toBe(`  ! ${report.warnings[0]}\n\n`);
    const done = shipReport('production');
    await noticeSecrets(setup([rows[0]!, rows[2]!]).io, api, 'prodapp00001', { mode: 'production' }, {}, done);
    expect(done.warnings).toEqual([]);
  });

  test('после ship: секрет с prefix «Basic » задают с --basic, остальные без него', async () => {
    const unset = (...names: string[]) => names.map((name) => ({ name, declared: true, set: false }));
    const own = setup(unset('BI_LOGIN'));
    await noticeSecrets(own.io, api, 'prodapp00001', { mode: 'production' }, { 'bi.example.com': { secret: 'BI_LOGIN', header: 'Authorization', prefix: 'Basic ' } });
    expect(own.err()).toContain('    npx pachca-app secret set BI_LOGIN --basic\n');
    const many = setup(unset('CRM_KEY', 'MB_BASIC', 'MB_KEY'));
    await noticeSecrets(many.io, api, 'copyapp00001', { mode: 'staging' }, {
      'crm.example.com': { secret: 'CRM_KEY', header: 'Authorization', prefix: 'Bearer ' },
      'bi.example.com': { headers: [{ header: 'Authorization', secret: 'MB_BASIC', prefix: 'Basic ' }, { header: 'X-API-Key', secret: 'MB_KEY' }] },
    });
    expect(many.err()).toContain(
      '    npx pachca-app secret set CRM_KEY --mode staging\n    npx pachca-app secret set MB_BASIC --basic --mode staging\n    npx pachca-app secret set MB_KEY --mode staging\n',
    );
  });

  test('после ship: всё задано или список не пришёл, строки нет и команда не падает', async () => {
    const done = setup([rows[0]!, rows[2]!]);
    await noticeSecrets(done.io, api, 'prodapp00001', { mode: 'production' });
    expect(done.err()).toBe('');
    const refused = fakeIo({ exec: () => cliError({ error: 'system: Платформа приложений недоступна', code: 502, type: 'PACHCA_API_ERROR' }) });
    await noticeSecrets(refused.io, api, 'prodapp00001', { mode: 'production' });
    expect(refused.err()).toBe('');
  });

  test('с другим адресом API ссылки нет, команда остаётся', async () => {
    const f = setup(rows, ['sk_test', '']);
    const t = { mode: 'production', app: 'prodapp00001' };
    await secret(f.io, local, t, 'list', undefined);
    await secret(f.io, local, t, 'set', 'CRM_KEY');
    await expect(secret(f.io, local, t, 'set', 'CRM_KEY')).rejects.toThrow(/^Значение пустое$/);
    await noticeSecrets(f.io, local, 'prodapp00001', t);
    expect(f.err()).toContain('Задать:\n    npx pachca-app secret set GEO_KEY --app prodapp00001\n');
    const none = setup([]);
    await secret(none.io, local, t, 'list', undefined);
    expect(none.err()).toBe('  Секретов нет\n');
    expect(f.err()).not.toContain('app.pachca.com');
  });
});

describe('подключённые боты', () => {
  const target = { mode: 'production', app: 'abc123def456' };
  const base = '/apps/abc123def456';
  const row = (over: object = {}) => ({
    name: 'reporter', scopes: ['messages:create', 'chats:read'], functions: ['reports.send'], status: 'not_connected', bot: null, granted_scopes: [], missing_scopes: [],
    connected_by_id: null, connected_at: null, last_used_at: null, last_function: null, last_method: null, ...over,
  });
  const linked = (granted: string[], missing: string[] = []) =>
    row({ status: missing.length ? 'scopes_missing' : 'connected', bot: { id: 1234, name: 'Отчёты' }, granted_scopes: granted, missing_scopes: missing });
  const route = (execs: Call[]) => execs.filter((c) => c.args[0] === 'api').map((c) => `${c.args[1]} ${c.args[2]}`);
  type Answer = Partial<ExecResult> | undefined;
  /** CLI Пачки с ответами методов: ключ «МЕТОД путь», остальное 404. */
  const cli = (answers: Record<string, unknown>, opts: { tty?: boolean; answers?: string[] } = {}) => {
    const out: string[] = [];
    const io = fakeIo({
      ...opts,
      exec: (c) => {
        if (c.args[0] !== 'api') return { stdout: '@pachca/cli/2026.12.0 darwin-arm64\n' };
        const a = answers[`${c.args[1]} ${c.args[2]}`];
        if (typeof a === 'function') return (a as () => Answer)() ?? {};
        return a === undefined ? cliError({ error: 'Не найдено', code: 404, type: 'PACHCA_API_ERROR', validation_code: 'not_found' }) : { stdout: JSON.stringify({ data: a }) };
      },
    });
    io.io.out = (t) => void out.push(t);
    return { ...io, out: () => out.join('') };
  };
  const world = { [`GET ${base}/bots`]: [row()], [`GET ${base}`]: { name: 'Сводки' }, 'GET /bots/1234': { id: 1234, name: 'Отчёты', webhook: { secret_token: 'top-secret' } }, [`PUT ${base}/bots/reporter`]: {} };
  const refused = (error: string, code: number, validation_code: string) => () => cliError({ error: `system: ${error}`, field: 'system', code, type: 'PACHCA_API_ERROR', validation_code });

  test('connect в терминале: кто, от имени кого и с какими правами, PUT после согласия', async () => {
    const { io, execs, err } = cli(world, { tty: true, answers: ['y'] });
    expect(await bot(io, api, target, 'connect', 'reporter', { bot: '1234' })).toBe(true);
    expect(err()).toContain('  Приложение «Сводки» сможет действовать от имени бота «Отчёты» (1234):\n    chats:read\n    messages:create\n');
    expect(err()).toContain('Бот reporter подключён. Токен хранит платформа, в коде его нет');
    expect(err()).not.toContain('top-secret');
    expect(route(execs)).toEqual([`GET ${base}/bots`, `GET ${base}`, 'GET /bots/1234', `PUT ${base}/bots/reporter`]);
    expect(JSON.parse(execs.at(-1)!.input!)).toEqual({ bot_id: 1234, scopes: ['chats:read', 'messages:create'] });
  });

  test('connect: отказ человека и запуск без терминала ничего не меняют и дают готовую команду', async () => {
    const same = 'npx pachca-app bot connect reporter --bot 1234 --scopes chats:read,messages:create --app abc123def456';
    for (const opts of [{ tty: true, answers: ['n'] }, { tty: false }]) {
      const { io, execs, err } = cli(world, opts);
      expect(await bot(io, api, target, 'connect', 'reporter', { bot: '1234' })).toBe(false);
      expect(err()).toContain(same);
      expect(route(execs).filter((r) => r.startsWith('PUT'))).toEqual([]);
    }
  });

  test('connect --scopes: вопроса нет, бот получает ровно эти права, даже если версия просит другие или его ещё не объявляет', async () => {
    for (const [name, scopes, sent] of [
      ['reporter', 'messages:create, chats:read', ['chats:read', 'messages:create']],
      ['reporter', 'users:read', ['users:read']],
      ['duty', 'chats:read', ['chats:read']],
    ] as const) {
      const c = cli({ ...world, [`PUT ${base}/bots/duty`]: {} });
      expect(await bot(c.io, api, target, 'connect', name, { bot: '1234', scopes })).toBe(true);
      expect(c.execs.at(-1)!.args).toContain(`${base}/bots/${name}`);
      expect(JSON.parse(c.execs.at(-1)!.input!)).toEqual({ bot_id: 1234, scopes: sent });
      expect(c.err()).toContain(`от имени бота «Отчёты» (1234):\n${sent.map((s) => `    ${s}\n`).join('')}`);
    }
  });

  test('connect: имени бота не узнать, показан id; замена другого бота названа', async () => {
    const { io, err } = cli({ ...world, 'GET /bots/77': refused('Действие запрещено', 403, 'not_authorized'), [`GET ${base}/bots`]: [linked(['chats:read', 'messages:create'])] });
    expect(await bot(io, api, target, 'connect', 'reporter', { bot: '77', scopes: 'chats:read,messages:create' })).toBe(true);
    expect(err()).toContain('от имени бота 77:');
    expect(err()).toContain('Сейчас подключён бот «Отчёты» (1234): приложение перестанет действовать от его имени');
  });

  test('connect: нет bots:write, отказ по боту, потерянный ответ', async () => {
    const connect = (put: unknown) => bot(cli({ ...world, [`PUT ${base}/bots/reporter`]: put }).io, api, target, 'connect', 'reporter', { bot: '1234', scopes: 'chats:read,messages:create' }).catch((e: unknown) => e);
    const narrow = (await connect(() => cliError({ error: 'Insufficient scope. Required: bots:write', type: 'PACHCA_SCOPE_ERROR', code: 403, scope: 'bots:write' }))) as CliError;
    expect(narrow.message).toContain('У входа CLI Пачки нет права bots:write. Для этой команды нужны права apps:write и bots:write');
    expect(narrow.message).not.toMatch(/apps:read и apps:write|custom-apps/);
    const text = 'Нужны права на бота: они есть у его создателя и у администраторов, если создатель разрешил им менять бота';
    const denied = (await connect(refused(text, 403, 'not_authorized'))) as ApiError;
    expect(denied.message).toBe(`PUT ${base}/bots/reporter: 403 ${text}`);
    const lost = (await connect(refused('Платформа приложений не ответила', 502, 'service_unavailable'))) as CliError;
    expect(lost.exitCode).toBe(8);
    expect(lost.message).toContain('Повторите ту же команду, повтор безопасен: npx pachca-app bot connect reporter --bot 1234 --scopes chats:read,messages:create --app abc123def456');
  });

  test('имя, подкоманда, id и права проверяются до запроса; бота нет в версии: какие есть', async () => {
    const { io, execs } = cli(world);
    await expect(bot(io, api, target, 'drop', 'reporter')).rejects.toThrow('bot: list, connect ИМЯ --bot <id бота> или disconnect ИМЯ');
    await expect(bot(io, api, target, 'disconnect', 'Reporter')).rejects.toThrow('Имя бота');
    await expect(bot(io, api, target, 'connect', 'reporter')).rejects.toThrow('Укажите id бота');
    await expect(bot(io, api, target, 'connect', 'reporter', { bot: '12x' })).rejects.toThrow('Укажите id бота');
    await expect(bot(io, api, target, 'connect', 'reporter', { bot: '1234', scopes: ' , ' })).rejects.toThrow('--scopes: права через запятую');
    expect(execs).toEqual([]);
    await expect(bot(io, api, target, 'connect', 'duty', { bot: '1234' })).rejects.toThrow(
      /Бота duty нет в текущей версии приложения, в ней объявлены: reporter\. .*npx pachca-app bot connect duty --bot 1234 --scopes <права через запятую> --app abc123def456/
    );
  });

  test('list: состояния, последний запрос и команды для тех, кому чего-то не хватает, у подключённого до загрузки его права', async () => {
    const early = { ...linked(['users:read']), name: 'writer', scopes: [], functions: [], last_used_at: '2026-12-23T09:30:00.000Z', last_function: 'team.sync', last_method: 'GET /users' };
    const { io, out, err } = cli({ [`GET ${base}/bots`]: [row({ name: 'duty', scopes: ['chats:read'] }), linked(['messages:create'], ['chats:read']), early] });
    await bot(io, api, target, 'list', undefined);
    expect(out()).toBe(
      'duty\tне подключён\t-\tchats:read\t-\nreporter\tне хватает прав chats:read\tОтчёты (1234)\tmessages:create chats:read\t-\n' +
        'writer\tподключён\tОтчёты (1234)\tusers:read\t2026-12-23T09:30:00.000Z team.sync GET /users\n'
    );
    expect(err()).toContain('Подключить duty: npx pachca-app bot connect duty --bot <id бота> --app abc123def456');
    expect(err()).toContain('Подключить reporter: npx pachca-app bot connect reporter --bot 1234 --app abc123def456');
    expect(err()).not.toContain('Подключить writer');
  });

  describe('disconnect', () => {
    const del = { [`DELETE ${base}/bots/reporter`]: null };
    const linkedWorld = { ...del, [`GET ${base}/bots`]: [linked(['chats:read', 'messages:create'])] };
    const gone = 'Бот reporter отключён, выданный приложению токен отозван';

    test('в терминале: бот, права и функции, которые перестанут работать, DELETE после согласия', async () => {
      const { io, execs, err } = cli(linkedWorld, { tty: true, answers: ['y'] });
      expect(await bot(io, api, target, 'disconnect', 'reporter')).toBe(true);
      expect(err()).toContain(
        '  Приложение перестанет действовать от имени бота «Отчёты» (1234):\n    chats:read\n    messages:create\n  Перестанут работать функции: reports.send\n'
      );
      expect(err()).toContain(gone);
      expect(route(execs)).toEqual([`GET ${base}/bots`, `DELETE ${base}/bots/reporter`]);
    });

    test('отказ человека и запуск без терминала ничего не меняют и дают команду с --force, с ней вопроса нет', async () => {
      for (const opts of [{ tty: true, answers: ['n'] }, { tty: false }]) {
        const { io, execs, err } = cli(linkedWorld, opts);
        expect(await bot(io, api, target, 'disconnect', 'reporter')).toBe(false);
        expect(err()).toContain('Ничего не изменено. Покажите это человеку и после его согласия выполните: ');
        expect(err()).toContain('npx pachca-app bot disconnect reporter --app abc123def456 --force');
        expect(route(execs)).toEqual([`GET ${base}/bots`]);
      }
      const { io, err } = cli(linkedWorld);
      expect(await bot(io, api, target, 'disconnect', 'reporter', { force: true })).toBe(true);
      expect(err()).toContain('Перестанут работать функции: reports.send');
      expect(err()).toContain(gone);
    });

    test('бот не подключён или его нет: спрашивать не о чем, повтор проходит', async () => {
      for (const rows of [[row()], []]) {
        const { io, execs, err } = cli({ ...del, [`GET ${base}/bots`]: rows });
        expect(await bot(io, api, target, 'disconnect', 'reporter')).toBe(true);
        expect(err()).toContain(gone);
        expect(route(execs).at(-1)).toBe(`DELETE ${base}/bots/reporter`);
      }
    });

    test('список закрыт управляющему только ботом: согласие всё равно нужно, где смотреть функции, сказано', async () => {
      const closed = [
        () => cliError({ error: 'Insufficient scope. Required: apps:read', type: 'PACHCA_SCOPE_ERROR', code: 403, scope: 'apps:read' }),
        refused('Действие запрещено', 403, 'not_authorized'),
      ];
      for (const list of closed) {
        const asked = cli({ ...del, [`GET ${base}/bots`]: list });
        expect(await bot(asked.io, api, target, 'disconnect', 'reporter')).toBe(false);
        expect(asked.err()).toContain('Какие функции перестанут работать, покажет npx pachca-app bot disconnect reporter --bot <id бота> --app abc123def456\n');
        const done = cli({ ...del, [`GET ${base}/bots`]: list });
        expect(await bot(done.io, api, target, 'disconnect', 'reporter', { force: true })).toBe(true);
        expect(done.err()).toContain(gone);
      }
    });

    describe('с --bot управляющий только ботом узнаёт функции от самого бота', () => {
      const list = { [`GET ${base}/bots`]: refused('Действие запрещено', 403, 'not_authorized') };
      const app = (over: object = {}) => ({ app_id: 'abc123def456', app_name: 'Сводки', name: 'reporter', scopes: ['messages:create'], functions: ['reports.send'], ...over });
      const own = (...apps: object[]) => ({ ...del, ...list, 'GET /bots/1234': { id: 1234, name: 'Отчёты', connected_apps: apps } });

      test('бот, права и функции, в готовой команде остаётся --bot, с --force DELETE', async () => {
        const asked = cli(own(app({ name: 'writer', functions: ['notes.add'] }), app()));
        expect(await bot(asked.io, api, target, 'disconnect', 'reporter', { bot: '1234' })).toBe(false);
        expect(asked.err()).toContain('от имени бота «Отчёты» (1234):\n    messages:create\n  Перестанут работать функции: reports.send\n');
        expect(asked.err()).toContain('npx pachca-app bot disconnect reporter --bot 1234 --app abc123def456 --force');
        expect(route(asked.execs)).toEqual([`GET ${base}/bots`, 'GET /bots/1234']);
        const done = cli(own(app()));
        expect(await bot(done.io, api, target, 'disconnect', 'reporter', { bot: '1234', force: true })).toBe(true);
        expect(route(done.execs).at(-1)).toBe(`DELETE ${base}/bots/reporter`);
        expect(done.err()).toContain(gone);
      });

      test('подключён не этот бот или связи уже нет: ничего не спрашивает и не отключает, под этим именем может работать другой', async () => {
        for (const apps of [[], [app({ app_id: 'other0000000' })], [app({ name: 'writer' })]]) {
          const { io, execs, err } = cli(own(...apps));
          expect(await bot(io, api, target, 'disconnect', 'reporter', { bot: '1234', force: true })).toBe(true);
          expect(err()).toContain('Бот 1234 под именем reporter к приложению abc123def456 не подключён, отключать нечего');
          expect(route(execs)).toEqual([`GET ${base}/bots`, 'GET /bots/1234']);
        }
        // Управляющий приложением видит связь сам: согласие было на бота 1234, а подключён уже другой
        const other = linked(['chats:read', 'messages:create']);
        const { io, execs, err } = cli({ ...del, [`GET ${base}/bots`]: [{ ...other, bot: { id: 5678, name: 'Дежурный' } }] });
        expect(await bot(io, api, target, 'disconnect', 'reporter', { bot: '1234', force: true })).toBe(true);
        expect(err()).toContain('Бот 1234 под именем reporter к приложению abc123def456 не подключён, отключать нечего');
        expect(route(execs)).toEqual([`GET ${base}/bots`]);
      });

      test('приложения бота не видны: согласие всё равно нужно', async () => {
        for (const answer of [{ id: 1234, name: 'Отчёты' }, refused('Действие запрещено', 403, 'not_authorized')]) {
          const { io, err } = cli({ ...del, ...list, 'GET /bots/1234': answer });
          expect(await bot(io, api, target, 'disconnect', 'reporter', { bot: '1234' })).toBe(false);
          expect(err()).toContain('Какие функции перестанут работать, этому входу не видно');
        }
      });
    });

    test('другой сбой списка и отказ в правах: ничего не отключено', async () => {
      const lost = cli({ ...del, [`GET ${base}/bots`]: () => cliError({ error: 'timeout', type: 'PACHCA_TIMEOUT_ERROR', code: null }) });
      await expect(bot(lost.io, api, target, 'disconnect', 'reporter', { force: true })).rejects.toThrow('timeout');
      expect(route(lost.execs)).toEqual([`GET ${base}/bots`]);
      const scope = () => cliError({ error: 'Insufficient scope. Required: apps:write', type: 'PACHCA_SCOPE_ERROR', code: 403, scope: 'apps:write' });
      const narrow = cli({ ...linkedWorld, [`DELETE ${base}/bots/reporter`]: scope });
      await expect(bot(narrow.io, api, target, 'disconnect', 'reporter', { force: true })).rejects.toThrow('нужны права apps:write или bots:write');
    });
  });

  const bots = { reporter: { scopes: ['chats:read', 'messages:create'] } };
  const functions = {
    'reports.names': { pachca: { as: { reporter: ['chats:read'] } } }, 'reports.send': { pachca: { as: { reporter: ['messages:create'] } } }, 'reports.own': { pachca: { bot: ['chats:read'] } },
  };
  const flags = { mode: 'production' };

  const id = target.app;
  const settings = 'https://app.pachca.com/integrations/apps/abc123def456';
  const inSettings = `    или в настройках приложения, вкладка «Боты»: ${settings}\n`;
  const inSettingsLater = `    Кто подключён сейчас, видно в настройках приложения, вкладка «Боты»: ${settings}\n`;
  const notConnected =
    '  ! Бот reporter не подключён: функции reports.names, reports.send ответят bot_not_connected\n' +
    '    Подключает владелец или администратор, которому можно менять этого бота: npx pachca-app bot connect reporter --bot <id бота> --scopes chats:read,messages:create\n';
  const narrowed =
    '  ! Боту reporter не хватает прав chats:read: функция reports.names ответит bot_scope_missing\n' +
    '    Заново подключает владелец или администратор, которому можно менять этого бота: npx pachca-app bot connect reporter --bot 1234 --scopes chats:read,messages:create\n';

  const before = async (rows: unknown, own: typeof bots | undefined = bots) => {
    const c = cli({ [`GET ${base}/bots`]: rows });
    const report = shipReport('production');
    const ready = await botsBeforeShip(c.io, api, id, flags, own, functions, 'npx pachca-app ship --name Сводки', report);
    return { ready, report, err: c.err(), execs: c.execs };
  };
  const after = async (answers: Record<string, unknown>, shipped = true, own: typeof bots = bots) => {
    const c = cli(answers);
    if (shipped) saveState(c.dir, DEFAULT_API, 'production', id, 3);
    await botsAfterCheck(c.io, {}, { mode: 'production' }, own, functions);
    return { err: c.err(), execs: c.execs };
  };

  test('до загрузки: без нужных прав загружать нельзя, команды с правами из сборки', async () => {
    const reporter = { id: 1234, name: 'Отчёты' };
    for (const [rows, text, lacks] of [
      [[], notConnected, { bot: null, missing: ['chats:read', 'messages:create'] }],
      [[row()], notConnected + inSettings, { bot: null, missing: ['chats:read', 'messages:create'] }],
      [[linked(['messages:create'], ['chats:read'])], narrowed + inSettings, { bot: reporter, missing: ['chats:read'] }],
    ] as const) {
      const refusedShip = await before(rows);
      expect(refusedShip.ready).toBe(false);
      expect(refusedShip.err).toContain(text);
      // Скрипту с --json хватает отчёта: кого подключить, какой командой и что запустить потом
      expect(refusedShip.report).toMatchObject({ status: 'consent_required', bots: [{ name: 'reporter', ...lacks }], approve: null, command: 'npx pachca-app ship --name Сводки' });
      expect(text).toContain(refusedShip.report.bots![0]!.command);
      expect(refusedShip.err).toContain('Ничего не загружено. Покажите человеку, каким ботам и какие права нужны');
      expect(refusedShip.err).toContain('загрузите: npx pachca-app ship --name Сводки\n');
    }
    // Прав больше, чем просит сборка, или в приложении есть ещё чужой ей бот: загрузке это не мешает
    const wide = linked(['chats:read', 'messages:create', 'users:read']);
    expect(await before([wide, row({ name: 'old' })])).toMatchObject({ ready: true, err: '', report: { status: 'failed', bots: null, command: null } });
    expect((await before(undefined, {} as typeof bots)).execs).toEqual([]);
    await expect(before(undefined)).rejects.toThrow('Не найдено');
  });

  test('после первой загрузки: предупреждение с командой, сбой запроса не мешает, приложение без ботов молчит', async () => {
    const after = async (rows: unknown, own: typeof bots | undefined = bots) => {
      const c = cli({ [`GET ${base}/bots`]: rows });
      const report = shipReport('production');
      await botsAfterShip(c.io, api, id, flags, own, functions, report);
      return { ...c, report };
    };
    const first = await after([row()]);
    expect(first.err()).toBe(notConnected + inSettings);
    expect(first.report).toMatchObject({ bots: [{ name: 'reporter', bot: null }], warnings: [] });
    const ready = await after([linked(['chats:read', 'messages:create'])]);
    expect(ready.err()).toBe('');
    expect(ready.report.bots).toBeNull();
    const lost = await after(undefined);
    expect(lost.err()).toContain('Связи подключённых ботов не проверены (Не найдено). Посмотреть их: npx pachca-app bot list');
    expect(lost.report).toMatchObject({ bots: null, warnings: [expect.stringContaining('Связи подключённых ботов не проверены')] });
    expect((await after([row()], {} as typeof bots)).execs).toEqual([]);
  });

  test('одно право заменили другим: команда оставляет права текущей версии, у ship и check она одна', async () => {
    const own = { reporter: { scopes: ['messages:create', 'users:read'] } };
    const rows = [linked(['chats:read', 'files:read', 'messages:create'])];
    const command = 'npx pachca-app bot connect reporter --bot 1234 --scopes chats:read,messages:create,users:read';
    const refusedShip = await before(rows, own);
    expect(refusedShip.ready).toBe(false);
    expect(refusedShip.report.bots).toMatchObject([{ name: 'reporter', missing: ['users:read'], command }]);
    const { err } = await after({ [`GET ${base}/bots`]: rows }, true, own);
    expect(err).toContain(`У бота reporter есть права, которых приложение не просит: files:read\n    Убрать их: ${command}\n`);
    expect(err.match(/npx pachca-app bot connect .*/g)).toEqual([command, command]);
  });

  test('бот приостановлен: list, check и ship говорят об этом, загрузке это не мешает, заново подключать не предлагают', async () => {
    const rows = [{ ...linked(['chats:read', 'messages:create']), bot: { id: 1234, name: 'Отчёты', suspended: true } }];
    const said = 'Бот reporter приостановлен: функции reports.names, reports.send ответят 403 access_denied. Верните его в Пачке или подключите другого';
    expect((await after({ [`GET ${base}/bots`]: rows })).err).toBe(`  ! ${said}\n`);
    expect(await before(rows)).toMatchObject({ ready: true, err: `  ! ${said}\n`, report: { bots: null, warnings: [said] } });
    const list = cli({ [`GET ${base}/bots`]: rows });
    await bot(list.io, api, target, 'list', undefined);
    expect(list.out()).toContain('reporter\tподключён, приостановлен\tОтчёты (1234)\t');
    expect(list.err()).toBe('  Бот reporter приостановлен, API отвечает на его запросы 403 access_denied. Верните его в Пачке или подключите другого\n');
  });

  test('после check: права папки рядом с правами токена, без приложения и без входа молчит', async () => {
    const absent = await after({ [`GET ${base}/bots`]: [] });
    expect(absent.err).toBe(notConnected);
    expect(absent.execs.at(-1)!.args).toEqual(expect.arrayContaining(['--timeout', '5']));
    // В папке боту прибавили право, а текущая версия его ещё не объявляет: подключают до загрузки
    expect((await after({ [`GET ${base}/bots`]: [{ ...linked(['messages:create']), scopes: ['messages:create'] }] })).err).toBe(narrowed + inSettingsLater);
    const ready = '  ✔ Бот reporter: подключён «Отчёты» (1234), прав хватает\n';
    expect((await after({ [`GET ${base}/bots`]: [linked(['chats:read', 'messages:create'])] })).err).toBe(ready);
    // Лишние права токена названы, а право, которое берёт только текущая версия, до загрузки новой остаётся
    const wide = { ...linked(['chats:read', 'messages:create', 'users:read', 'files:read']), scopes: ['messages:create', 'users:read'] };
    expect((await after({ [`GET ${base}/bots`]: [wide] })).err).toBe(
      `${ready}  ! У бота reporter есть права, которых приложение не просит: files:read\n` +
        '    Убрать их: npx pachca-app bot connect reporter --bot 1234 --scopes chats:read,messages:create,users:read\n',
    );
    expect((await after({}, false)).execs).toEqual([]);
    expect((await after({ [`GET ${base}/bots`]: () => cliError({ error: 'Token not found', type: 'PACHCA_AUTH_ERROR', code: null }) })).err).toBe('');
    expect((await after({ [`GET ${base}/bots`]: () => cliError({ error: 'timeout', type: 'PACHCA_TIMEOUT_ERROR', code: null }) })).err).toContain('не проверены');
    // Вход есть, а права на приложения у него нет: молчание выглядело бы как успешная проверка
    const narrow = () => cliError({ error: 'Insufficient scope. Required: apps:read', type: 'PACHCA_SCOPE_ERROR', code: 403, scope: 'apps:read' });
    expect((await after({ [`GET ${base}/bots`]: narrow })).err).toMatch(/Связи подключённых ботов не проверены .*нет права apps:read.*Посмотреть их: npx pachca-app bot list/);
  });

  test('с другим адресом API ссылки на настройки нет, команда остаётся', async () => {
    const c = cli({ [`GET ${base}/bots`]: [row()] });
    await botsAfterShip(c.io, { url: 'http://127.0.0.1:1/api' }, id, flags, bots, functions, shipReport('production'));
    expect(c.err()).toBe(notConnected);
  });

  test('--bot только у bot connect и bot disconnect, --scopes только у bot connect', async () => {
    const { io, execs, err } = cli(world);
    expect(await main(['bot', 'list', '--bot', '1'], io)).toBe(2);
    expect(err()).toContain('--bot только для bot connect ИМЯ и bot disconnect ИМЯ');
    expect(await main(['bot', 'disconnect', 'reporter', '--bot', 'Отчёты', '--app', 'abc123def456'], io)).toBe(2);
    expect(err()).toContain('--bot: id бота числом');
    expect(await main(['bot', 'disconnect', 'reporter', '--scopes', 'chats:read'], io)).toBe(2);
    expect(await main(['ship', '--scopes', 'chats:read'], io)).toBe(2);
    expect(err()).toContain('--scopes только для bot connect ИМЯ');
    expect(route(execs)).toEqual([]);
  });
});

describe('preview: флаги', () => {
  const run = async (...argv: string[]) => {
    const f = fakeIo({ fetch: () => new Response('{"latest":"0.0.0"}') });
    const code = await main(argv, f.io);
    return { code, err: f.err() };
  };

  test.each([
    [['preview', '--view', 'huge'], '--view работает только со снимками'],
    [['preview', '--shots', '--view', 'huge'], '--view: нет вида huge'],
    [['preview', '--shots', '--view', 'panel,tiny'], '--view: нет вида tiny'],
    [['preview', '/x'], 'снимок или адрес выбирают только для снимков'],
    [['preview', 'calendar'], 'снимок или адрес выбирают только для снимков'],
    [['preview', '--tall'], '--tall работает только со снимками'],
    [['preview', '--port', '0'], '--port: число от 1 до 65535'],
    [['preview', '--port', '70000'], '--port: число от 1 до 65535'],
    [['preview', '--port', 'abc'], '--port: число от 1 до 65535'],
    [['preview', '--shots', '--port', '4178'], '--port только для экранов в браузере'],
    [['preview', 'Bad_Name', '--shots'], 'Bad_Name: это не имя снимка'],
    [['preview', '--shots', '//evil'], 'адрес экрана начинается с одной /'],
    [['preview', '--shots', `/${'a'.repeat(1024)}`], 'длиннее 1024 знаков'],
    [['preview', '--space-color', '155,0.15'], SPACE_ERROR],
    [['preview', '--space-color', '155,0.15,0.56,1'], SPACE_ERROR],
    [['preview', '--space-color', ''], SPACE_ERROR],
    [['preview', '--space-color', '400,0.15,0.56'], SPACE_ERROR],
    [['preview', '--space-color', '155,1.5,0.56'], SPACE_ERROR],
    [['preview', '--space-color', '155,0.15,1.2'], SPACE_ERROR],
    [['preview', '--space-color=-30,0.15,0.56'], SPACE_ERROR],
    [['preview', '--space-color', 'abc'], SPACE_ERROR],
    [['preview', '--space-color', '155,NaN,0.56'], SPACE_ERROR],
    [['preview', '--shots', '--space-color', '155°,0.15,0.56'], SPACE_ERROR],
  ])('%j: код 2, текст и справка', async (argv, text) => {
    const { code, err } = await run(...argv);
    expect(code).toBe(2);
    expect(err).toContain(text);
    expect(err).toContain('pachca-app');
    expect(err).toMatch(/^ {2}preview \[снимок\|\/путь …\]/m);
  });

  test('справка: строка preview, флаги снимков и браузер для них', async () => {
    const { code, err } = await run('--help');
    expect(code).toBe(0);
    expect(err).toMatch(/^ {2}preview\b/m);
    for (const flag of ['--shots', '--view <виды>', '--tall', '--port <порт>', '--space-color <о,н,с>', 'PACHCA_APP_BROWSER']) expect(err).toContain(flag);
    expect(err).toContain('(оттенок, насыщенность, светлота)');
    expect(err).toMatch(/--tall +снимок во всю высоту прокрутки, до 4000 пикселей\n/);
    expect(err).toContain('3 проверка, сборка или снимки нашли ошибку');
  });

  test('--space-color с верным цветом проходит флаги, дальше проверка папки без справки', async () => {
    for (const argv of [['preview', '--space-color', '155,0.15,0.56'], ['preview', '--shots', '--space-color', '271,0.22,0.5482']]) {
      const { code, err } = await run(...argv);
      expect(code).toBe(3);
      expect(err).toContain('нет schema.ts');
      expect(err).not.toContain('--space-color:');
      expect(err).not.toMatch(/^ {2}preview \[снимок\|\/путь …\]/m);
    }
  });

  test('--space-color: три числа с пробелами дают тот же css, что расчёт пакета, без флага цвета нет', () => {
    const green = cases.find((c) => c.name === 'Зелёный')!;
    expect(spaceColor(' 155 , 0.15 , 0.56 ')).toEqual({ color: { hue: 155, chroma: 0.15, lightness: 0.56 }, css: green.css });
    expect(spaceColor('0,0,0')).toEqual({ color: { hue: 0, chroma: 0, lightness: 0 }, css: expect.stringContaining('{--pui-space-primary-l:0;') });
    expect(spaceColor('360,1,1')?.css).toContain('--pui-space-primary-h:0}');
    expect(spaceColor(undefined)).toBeUndefined();
    expect(() => spaceColor('155,0.15')).toThrow(SPACE_ERROR);
  });

  test('старого флага --space нет', async () => {
    const { code, err } = await run('preview', '--space', '155,0.15,0.56');
    expect(code).toBe(2);
    expect(err).toContain('--space');
  });

  test('строки событий в терминале: ✖ для поломок, ! для заметок', () => {
    expect(eventLine({ kind: 'missing', name: 'vacations.inMonth', args: { month: '2026-12' } })).toEqual({
      problem: true,
      text: 'нет примера: vacations.inMonth {"month":"2026-12"}',
    });
    expect(eventLine({ kind: 'error', message: 'TypeError: x' })).toEqual({ problem: true, text: 'ошибка на странице: TypeError: x' });
    expect(eventLine({ kind: 'link', href: 'https://example.com/' }).text).toBe(
      'ссылка https://example.com/: в Пачке её открыло бы окно Пачки, здесь открыта в новой вкладке'
    );
    expect(eventLine({ kind: 'unanswered', name: 'people.hello', fn: 'action' })).toEqual({ problem: false, text: 'без примера, ответ undefined: people.hello' });
  });
});

test('secret set --basic кодирует только пару логин:пароль и передаёт её через stdin', async () => {
  const value = 'user:пароль:123';
  const encoded = Buffer.from(value).toString('base64');
  const args = ['secret', 'set', 'BASIC', '--basic', '--app', 'abc123def456'];
  const setup = (answer: string) => fakeIo({
    answers: [answer],
    exec: (c) => c.args[0] === '--version' ? { stdout: '@pachca/cli/0.0.0 darwin-arm64 node-v22.14.0\n' } : {},
  });
  const { io, execs, err } = setup(value);
  expect(await main(args, io)).toBe(0);
  expect(JSON.parse(execs.at(-1)!.input!)).toEqual({ value: encoded });
  for (const s of [value, encoded]) expect(err() + execs.flatMap((c) => c.args).join(' ')).not.toContain(s);
  const bad = setup('user');
  expect(await main(args, bad.io)).not.toBe(0);
  expect(bad.execs.some((c) => c.args.includes('PUT'))).toBe(false);
});
