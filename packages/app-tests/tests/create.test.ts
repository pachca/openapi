import { build } from '@pachca/app-sdk/build';
import { create, packageManager, VERSION } from '@pachca/create-app';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { json, tmp } from './apps.js';

const dir = tmp('Created App');
const installed: string[] = [];

beforeAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await create(dir, { name: 'Заметки команды', install: (d) => void installed.push(d), log: () => {} });
});

test('package.json: SDK и хуки ровно своей версии, название для первой загрузки', () => {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  expect(pkg).toMatchObject({ name: 'created-app', private: true, type: 'module', pachca: { name: 'Заметки команды' } });
  expect(pkg.dependencies['@pachca/app-sdk']).toBe(VERSION);
  expect(pkg.dependencies['@pachca/app-react']).toBe(VERSION);
  expect(Object.keys(pkg.devDependencies)).toContain('vite');
  expect(installed).toEqual([dir]);
});

test('шаблон скопирован после установки, название подставлено', () => {
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('<title>Заметки команды</title>');
  expect(existsSync(join(dir, '.gitignore'))).toBe(true);
  expect(existsSync(join(dir, 'AGENTS.md'))).toBe(true);
});

test('в непустую папку не создаёт', async () => {
  await expect(create(dir, { install: () => {} })).rejects.toThrow('не пустая');
});

describe('сбой установки', () => {
  const broken = tmp('create-broken');
  const halfInstalled = (extra?: string) => (d: string) => {
    mkdirSync(join(d, 'node_modules', 'react'), { recursive: true });
    for (const f of ['package-lock.json', 'bun.lock', 'pnpm-lock.yaml', 'yarn.lock']) writeFileSync(join(d, f), '');
    if (extra) writeFileSync(join(d, extra), 'моё');
    throw new Error('npm install не прошёл');
  };
  const failed = (install: (d: string) => void) =>
    create(broken, { install, log: () => {} }).then(
      () => '',
      (e: Error) => e.message
    );

  beforeEach(() => rmSync(broken, { recursive: true, force: true }));

  test('папки не было: убрана целиком, та же команда проходит', async () => {
    expect(await failed(halfInstalled())).toMatch(/^npm install не прошёл\. Папка .*create-broken убрана: .*повторите ту же команду$/);
    expect(existsSync(broken)).toBe(false);
    await create(broken, { install: () => {}, log: () => {} });
    expect(existsSync(join(broken, 'AGENTS.md'))).toBe(true);
  });

  test('папка была пустой: остаётся пустой, та же команда проходит', async () => {
    mkdirSync(broken, { recursive: true });
    expect(await failed(halfInstalled())).toContain('снова пустая');
    expect(readdirSync(broken)).toEqual([]);
    await create(broken, { install: () => {}, log: () => {} });
    expect(existsSync(join(broken, 'AGENTS.md'))).toBe(true);
  });

  test.each([true, false])('чужой файл не удаляется (папка была: %s)', async (existed) => {
    if (existed) mkdirSync(broken, { recursive: true });
    expect(await failed(halfInstalled('заметка.txt'))).toMatch(/осталось: заметка\.txt\. .*уберите это или выберите другую папку/);
    expect(readdirSync(broken)).toEqual(['заметка.txt']);
    expect(readFileSync(join(broken, 'заметка.txt'), 'utf8')).toBe('моё');
  });

  test('соседняя папка, созданная тем же путём, остаётся', async () => {
    const one = join(broken, 'one');
    await expect(
      create(one, {
        install: (d) => {
          mkdirSync(join(broken, 'two'));
          halfInstalled()(d);
        },
        log: () => {},
      })
    ).rejects.toThrow('убрана');
    expect(readdirSync(broken)).toEqual(['two']);
  });

  test('заготовка не легла: чужое, из-за чего она не легла, остаётся', async () => {
    const message = await failed((d) => {
      mkdirSync(join(d, 'src'));
      writeFileSync(join(d, 'src', 'main.tsx'), 'моё');
    });
    expect(message).toContain('уже есть src/main.tsx');
    expect(readdirSync(broken)).toEqual(['src']);
  });
});

describe('код заготовки', () => {
  const made = tmp('create-code');
  const load = (file: string) => import(/* @vite-ignore */ join(made, file));

  beforeAll(async () => {
    rmSync(made, { recursive: true, force: true });
    await create(made, { install: () => {}, log: () => {} });
    await build(made, { skipCheck: true, log: () => {} });
  });

  test('база включается таблицами, в манифесте её не просят', () => {
    expect(readFileSync(join(made, 'manifest.ts'), 'utf8')).not.toContain('db:');
    expect(json(made, 'manifest.json').db).toBe(true);
  });

  test('список заметок: без сотрудника отказ, выборка с пределом и только своя', async () => {
    const { functions } = await import(/* @vite-ignore */ pathToFileURL(join(made, 'dist', 'app.js')).href);
    const asked: unknown[] = [];
    const query = {
      withIndex: (name: string, range: (q: unknown) => unknown) => {
        range({ eq: (field: string, value: unknown) => asked.push(name, field, value) });
        return query;
      },
      order: () => query,
      take: (n: number) => (asked.push(n), []),
    };
    const list = (actor: unknown) => functions['notes.list'].handler({ actor, db: { query: () => query } }, {});
    await expect((async () => list(null))()).rejects.toMatchObject({ code: 'unauthorized', status: 401, message: expect.stringContaining('Нужен сотрудник') });
    expect(asked).toEqual([]);
    expect(await list({ id: '7', role: 'user' })).toEqual([]);
    expect(asked).toEqual(['by_owner', 'owner', '7', 100]);
  });

  test('экран ошибки: текст своего отказа виден, текст сбоя нет', async () => {
    class FunctionError extends Error {
      constructor(readonly status: number, readonly code: string, message: string) {
        super(message);
      }
    }
    (globalThis as { pachca?: unknown }).pachca = { FunctionError };
    const { router } = await load('src/router.tsx');
    const screen = (error: unknown) =>
      renderToStaticMarkup(createElement(router.options.defaultErrorComponent, { error, reset: () => {} }));
    expect(screen(new FunctionError(404, 'not_found', 'Этой заметки уже нет'))).toContain('Этой заметки уже нет');
    for (const e of [new FunctionError(500, 'function_error', 'SECRET at line 5'), new TypeError('SECRET is undefined')]) {
      expect(screen(e)).toContain('Что-то пошло не так');
      expect(screen(e)).not.toContain('SECRET');
    }
    expect(screen(new FunctionError(429, 'rate_limited', 'rate limit exceeded'))).not.toContain('rate limit');
  });

  test('роутер: «/» ведёт в раздел заметок, его вкладка выбрана и на экране заметки', async () => {
    const { createMemoryHistory, isRedirect, RouterProvider } = await import('@tanstack/react-router');
    const { router } = await load('src/router.tsx');
    let to: unknown;
    try {
      router.routesById['/'].options.beforeLoad();
    } catch (e) {
      to = isRedirect(e) && e.options.to;
    }
    expect(to).toBe('/notes');
    const tab = async (path: string) => {
      router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [path] }) });
      await router.load();
      return /<a[^>]*aria-current="page"[^>]*>Заметки</.test(renderToStaticMarkup(createElement(RouterProvider, { router })));
    };
    expect(await tab('/notes')).toBe(true);
    expect(await tab('/notes/3')).toBe(true);
  });

  test('.gitignore: сборка и личное, файлы режимов остаются в git', () => {
    spawnSync('git', ['init', '-q'], { cwd: made });
    const ignored = (f: string) => spawnSync('git', ['check-ignore', '-q', f], { cwd: made }).status === 0;
    expect(['.env.local', '.env.staging.local', 'node_modules/x', 'dist/app.js', '_generated/api.ts'].filter((f) => !ignored(f))).toEqual([]);
    expect(['.env', '.env.staging', '.env.example', '.pachca-app.json', 'package-lock.json'].filter(ignored)).toEqual([]);
    rmSync(join(made, '.git'), { recursive: true, force: true });
  });
});

test('engines трёх пакетов как у Vite, от которого зависит SDK', () => {
  const require = createRequire(import.meta.url);
  const pkg = (name: string) => require(`${name}/package.json`) as { engines: { node: string } };
  const vite = createRequire(require.resolve('@pachca/app-sdk/package.json'))('vite/package.json') as { engines: { node: string } };
  expect(['app-sdk', 'app-react', 'create-app'].map((p) => pkg(`@pachca/${p}`).engines.node)).toEqual(Array(3).fill(vite.engines.node));
});

test('AGENTS.md называет только те команды и флаги, что есть у pachca-app', () => {
  const sdk = dirname(createRequire(import.meta.url).resolve('@pachca/app-sdk/package.json'));
  const help = spawnSync(process.execPath, [join(sdk, 'dist', 'cli', 'bin.js'), '--help'], { encoding: 'utf8' }).stderr;
  const lines = readFileSync(join(dir, 'AGENTS.md'), 'utf8').split('\n').filter((l) => l.includes('npx pachca-app '));
  const used = lines.flatMap((l) => [...l.matchAll(/npx pachca-app ([a-z]+)([^`#]*)/g)].flatMap(([, command, rest]) => [command!, ...rest!.match(/--[a-z-]+/g) ?? []]));
  expect(used).toContain('--visibility');
  expect([...new Set(used)].filter((w) => !new RegExp(`(^|[^a-z-])${w}([^a-z-]|$)`, 'm').test(help))).toEqual([]);
});

test('менеджер пакетов того, кто запустил create', () => {
  expect(packageManager('pnpm/9.1.0 npm/? node/v22')).toBe('pnpm');
  expect(packageManager('bun/1.3.4 npm/? node/v24')).toBe('bun');
  expect(packageManager('npm/10.9.0 node/v22')).toBe('npm');
  expect(packageManager('')).toBe('npm');
});

const bin = join(dirname(createRequire(import.meta.url).resolve('@pachca/create-app/package.json')), 'dist', 'bin.js');
const fakes = tmp('create-bin');
/** Вместо npm скрипт, в PATH кроме него только системное: без сети и без CLI Пачки. */
const runBin = (args: string[], npm = 'exit 0', cwd?: string) => {
  mkdirSync(fakes, { recursive: true });
  writeFileSync(join(fakes, 'npm'), `#!/bin/sh\n${npm}\n`, { mode: 0o755 });
  return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8', env: { PATH: `${fakes}:/bin:/usr/bin`, npm_config_user_agent: 'npm/10.9.0' } });
};

test('bin: без папки подсказка и код 2', () => {
  const r = runBin([]);
  expect(r.status).toBe(2);
  expect(r.stderr).toContain('npm create @pachca/app@latest <папка>');
});

test('bin: неизвестный флаг, подсказка и код 2', () => {
  const r = runBin(['notes', '--title', 'Заметки']);
  expect(r.status).toBe(2);
  expect(r.stderr).toContain('--title');
  expect(r.stderr).toContain('npm create @pachca/app@latest <папка>');
});

test('bin: в непустую папку отказ с подсказкой', () => {
  const r = runBin([dir]);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('не пустая');
  expect(r.stderr).toContain('npm create @pachca/app@latest');
});

test('bin: следующие шаги ведут сначала в копию', () => {
  const made = tmp('create-steps');
  rmSync(made, { recursive: true, force: true });
  const r = runBin([made]);
  expect(r.status).toBe(0);
  const steps = [...r.stderr.matchAll(/npx pachca-app (\S+(?: --mode staging)?)/g)].map((m) => m[1]);
  expect(steps).toEqual(['check', 'ship --mode staging', 'ship']);
});

test.each([['Мои заявки', "'Мои заявки'"], ["it's", "'it'\\''s'"], ['=заявки', "'=заявки'"], ['заявки', 'заявки']])('bin: cd в папку «%s»', (name, quoted) => {
  const parent = tmp('create-quoted');
  rmSync(parent, { recursive: true, force: true });
  mkdirSync(parent, { recursive: true });
  const r = runBin([name], 'exit 0', parent);
  expect(r.status).toBe(0);
  expect(r.stderr).toContain(`\n  cd ${quoted}\n`);
});

test('bin: вместо папки файл, обычный отказ', () => {
  const file = join(tmp('create-bin'), 'файл.txt');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'моё');
  const r = runBin([file]);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain(`${file} это файл, а нужна новая папка`);
  expect(r.stderr).not.toContain('ENOTDIR');
});

test.each([
  ['не прошёл', 'mkdir node_modules; exit 1', 'npm install не прошёл, причина в его выводе выше'],
  ['прерван по Ctrl+C', 'kill -INT $PPID; kill -INT $$', 'npm install прерван'],
])('bin: npm install %s, папки не остаётся', (_, npm, why) => {
  const made = tmp('create-failed');
  rmSync(made, { recursive: true, force: true });
  const r = runBin([made], npm);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain(why);
  expect(r.stderr).toContain('повторите ту же команду');
  expect(existsSync(made)).toBe(false);
});
