import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { ApiError, call, DEFAULT_API, resolveApi } from '../src/cli/api.ts';
import { cliSetupHint, type RunSync } from '../src/cli/setup.ts';
import { connector, consentFile, noticeSecrets, remove, secret } from '../src/cli/commands.ts';
import { CliError, nodeIo, type ExecResult, type Io } from '../src/cli/io.ts';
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
      warnings: [], approve: null, consentUrl: null, command: null, html: null, error: { code: null, message: expect.stringContaining('CLI Пачки не установлен'), problems: [] },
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

describe('ожидание, которое можно снять', () => {
  test('вопрос: по сигналу пустой ответ, ввод больше никто не слушает; без сигнала ответ строкой', async () => {
    const stdin = new PassThrough();
    const spy = vi.spyOn(process, 'stdin', 'get').mockReturnValue(stdin as unknown as typeof process.stdin);
    try {
      const stop = new AbortController();
      const taken = nodeIo().ask('Загрузить? ', { signal: stop.signal });
      stdin.write('нед');
      await vi.waitFor(() => expect(stdin.readableLength).toBe(0));
      stop.abort();
      expect(await taken).toBe('');
      expect(stdin.listenerCount('data')).toBe(0);
      expect(stdin.isPaused()).toBe(true);

      const later = new AbortController();
      const answered = nodeIo().ask('Загрузить? ', { signal: later.signal });
      stdin.write('да\n');
      expect(await answered).toBe('да');
      later.abort();
      expect(stdin.listenerCount('data')).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  test('пауза и команда: по сигналу кончаются сразу', async () => {
    const stop = new AbortController();
    const started = Date.now();
    const waits = [
      nodeIo().sleep(60_000, stop.signal),
      nodeIo().exec(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { signal: stop.signal }),
    ];
    stop.abort();
    const [, command] = await Promise.all(waits);
    expect(command).toMatchObject({ status: null, missing: false });
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});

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
  const link = (app: string) => `в настройках приложения, вкладка «Секреты»: https://app.pachca.com/integrations/apps/${app}?tab=secrets`;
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
    expect(none.err()).toBe('  Секретов нет. Настройки приложения, вкладка «Секреты»: https://app.pachca.com/integrations/apps/prodapp00001?tab=secrets\n');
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
