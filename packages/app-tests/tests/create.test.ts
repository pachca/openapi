import { build, check, scaffold, TEMPLATE_DIR } from '@pachca/app-sdk/build';
import { create, EXAMPLES_DIR, examples, packageManager, UsageError, VERSION } from '@pachca/create-app';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { app, json, tmp } from './apps.js';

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

  test('база включается таблицами схемы', () => {
    expect(existsSync(join(made, 'manifest.ts'))).toBe(false);
    expect(json(made, 'app.json').db).toBe(true);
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
    expect(await list(null)).toMatchObject({ ok: false, error: { code: 'unauthorized', status: 401, message: expect.stringContaining('Нужен сотрудник') } });
    expect(asked).toEqual([]);
    expect(await list({ id: '7', role: 'user' })).toEqual({ ok: true, value: [] });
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
    for (const e of [new FunctionError(500, 'platform_function_error', 'SECRET at line 5'), new TypeError('SECRET is undefined')]) {
      expect(screen(e)).toContain('Что-то пошло не так');
      expect(screen(e)).not.toContain('SECRET');
    }
    expect(screen(new FunctionError(429, 'platform_rate_limited', 'rate limit exceeded'))).not.toContain('rate limit');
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
    expect(['.env.local', '.env.staging.local', 'node_modules/x', 'dist/app.js', '_generated/api.ts', '.preview/x.png'].filter((f) => !ignored(f))).toEqual([]);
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
  expect(used).toContain('--listed');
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

test('bin: следующие шаги ведут сразу к загрузке приложения', () => {
  const made = tmp('create-steps');
  rmSync(made, { recursive: true, force: true });
  const r = runBin([made]);
  expect(r.status).toBe(0);
  const steps = [...r.stderr.matchAll(/npx pachca-app (\S+(?: --mode staging)?)/g)].map((m) => m[1]);
  expect(steps).toEqual(['check', 'preview', 'ship']);
  expect(r.stderr).not.toContain('из примера');
  expect(r.stderr).not.toContain('описание примера');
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

// Готовые приложения `--from`: список один, packages/create-app/examples.json. Сборка create-app кладёт их в dist/examples.
const LIST = JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { name: string; dir: string }[];
const NOT_SOURCE = ['_generated', 'dist', '.preview', 'node_modules'];
/** Файлы папки путями через `/`; `source`: без того, что приложение не хранит в исходниках. */
const files = (root: string, source = false, rel = ''): string[] =>
  readdirSync(join(root, rel))
    .filter((f) => !source || !(NOT_SOURCE.includes(f) || f.startsWith('.')))
    .flatMap((f) => {
      const p = rel ? `${rel}/${f}` : f;
      return statSync(join(root, p)).isDirectory() ? files(root, source, p) : [p];
    })
    .sort();
const sdkBin = join(dirname(createRequire(import.meta.url).resolve('@pachca/app-sdk/package.json')), 'dist', 'cli', 'bin.js');
const withoutTitle = (html: string) => html.replace(/<title>[^<]*<\/title>/, '');

test('в пакете ровно примеры из examples.json, по порядку, с названием и описанием', () => {
  expect(examples().map((e) => e.name)).toEqual(LIST.map((e) => e.name));
  for (const e of examples()) {
    expect(e.title, e.name).toMatch(/\S/);
    expect(e.description, e.name).toMatch(/\S/);
  }
  expect(readdirSync(EXAMPLES_DIR).sort()).toEqual([...LIST.map((e) => e.name), 'index.json'].sort());
  for (const { name, dir } of LIST) expect(files(join(EXAMPLES_DIR, name)), name).toEqual(files(app(dir), true));
});

test('turbo.json: сборка create-app зависит ровно от папок примеров', () => {
  const turbo = JSON.parse(readFileSync(fileURLToPath(new URL('../../../turbo.json', import.meta.url)), 'utf8'));
  const inputs: string[] = turbo.tasks['@pachca/create-app#build'].inputs;
  const dirs = inputs.map((i) => /^\.\.\/app-tests\/apps\/([^*/!]+)\/\*\*$/.exec(i)?.[1]).filter(Boolean);
  expect(dirs).toEqual(LIST.map((e) => e.dir));
  expect(inputs).toEqual(expect.arrayContaining(['!../app-tests/apps/*/_generated/**', '!../app-tests/apps/*/dist/**', '!../app-tests/apps/*/.preview/**']));
});

describe.concurrent('из готового приложения', () => {
  test.each(LIST)('$name: код примера, из шаблона только файлы проекта, check и build проходят', async ({ name, dir: from }) => {
    const made = tmp(`create-from-${name}`);
    rmSync(made, { recursive: true, force: true });
    const title = `Проверка «${name}» & <${name}>`;
    await create(made, { from: name, name: title, install: () => {}, log: () => {} });
    const example = join(EXAMPLES_DIR, name);
    const own = files(example);
    const project = ['.gitignore', 'AGENTS.md', 'package.json', ...['tsconfig.json', 'server/tsconfig.json'].filter((f) => !own.includes(f))];
    expect(files(made)).toEqual([...own, ...project].sort());
    for (const f of own.filter((f) => f !== 'index.html')) expect(readFileSync(join(made, f)).equals(readFileSync(join(example, f))), f).toBe(true);
    expect(own).toContain('preview.ts');
    // код заготовки не лёг: ни заметок, ни её бота
    expect(existsSync(join(made, 'server/notes.ts'))).toBe(false);
    expect(existsSync(join(made, 'src/screens/Notes.tsx'))).toBe(false);
    if (existsSync(join(made, 'server/bot.ts'))) {
      expect(readFileSync(join(made, 'server/bot.ts'), 'utf8')).not.toBe(readFileSync(join(TEMPLATE_DIR, 'server/bot.ts'), 'utf8'));
    }
    const html = readFileSync(join(made, 'index.html'), 'utf8');
    expect(html).toContain(`<title>Проверка «${name}» &#38; &#60;${name}&#62;</title>`);
    expect(withoutTitle(html)).toBe(withoutTitle(readFileSync(join(app(from), 'index.html'), 'utf8')));
    expect(readFileSync(join(made, '.gitignore'), 'utf8')).toBe(readFileSync(join(TEMPLATE_DIR, 'gitignore'), 'utf8'));
    expect(readFileSync(join(made, 'AGENTS.md'), 'utf8')).toContain(`Начато с примера \`${name}\` (\`npm create @pachca/app@latest <папка> -- --from ${name}\`)`);
    expect(JSON.parse(readFileSync(join(made, 'package.json'), 'utf8')).pachca).toEqual({ name: title });
    expect(await check(made)).toMatchObject({ ok: true, problems: [] });
    await build(made, { skipCheck: true, log: () => {} });
  });
});

// Без браузера на компьютере снимки пропускаются, в CI (PACHCA_PREVIEW_SHOTS=required) обязательны.
describe('снимки готовых приложений', () => {
  test.for(LIST)('$name: preview --shots в 350, на телефоне и виджеты в двух ширинах без ошибок', async ({ name }, ctx) => {
    const made = tmp(`create-from-${name}`);
    // Асинхронно, как в preview.test.ts: снимки всех примеров подряд через spawnSync держали процесс тестов больше минуты
    const r = await new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
      execFile(process.execPath, [sdkBin, 'preview', '--shots', '--view', 'panel,phone,widget,widget-narrow'], { cwd: made, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: 110_000, maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
        done({ status: error ? (typeof error.code === 'number' ? error.code : null) : 0, stdout, stderr }),
      );
    });
    if (r.status === 1 && /нет браузера/.test(r.stderr) && process.env.PACHCA_PREVIEW_SHOTS !== 'required') return ctx.skip();
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    const report = JSON.parse(readFileSync(join(made, '.preview', 'report.json'), 'utf8')) as {
      problems: number;
      shots: { name: string; views: { view: string }[] }[];
    };
    expect(report.problems).toBe(0);
    expect(report.shots.length).toBeGreaterThan(0);
    const views = (shot: (typeof report.shots)[number]) => shot.views.map((v) => v.view);
    const screens = report.shots.filter((shot) => views(shot)[0] === 'panel');
    for (const shot of screens) expect(views(shot), shot.name).toEqual(['panel', 'phone']);
    for (const shot of report.shots) if (!screens.includes(shot)) expect(views(shot), shot.name).toEqual(['widget', 'widget-narrow']);
    const pngs = readdirSync(join(made, '.preview')).filter((f) => f.endsWith('.png'));
    expect(pngs.sort()).toEqual(report.shots.flatMap((s) => views(s).map((v) => `${s.name}.${v}.png`)).sort());
  });
});

test('scaffold с примером: без index.html в корне название в public/, недостающие tsconfig из шаблона, лишнее не берётся', () => {
  const example = tmp('scaffold-example-src');
  const made = tmp('scaffold-example');
  for (const d of [example, made]) rmSync(d, { recursive: true, force: true });
  const put = (f: string, text: string) => {
    mkdirSync(dirname(join(example, f)), { recursive: true });
    writeFileSync(join(example, f), text);
  };
  put('public/index.html', '<!doctype html><title>Пример</title><p>бот</p>');
  put('browser.ts', 'export default {};\n');
  put('schema.ts', 'export default {};\n');
  for (const f of ['.env', '.env.local', '_generated/api.ts', 'dist/app.js', '.preview/a.png', 'node_modules/x/index.js', 'package.json', 'AGENTS.md']) put(f, 'не из примера');
  scaffold(made, { name: 'Бот <команды> $& $1', example: { dir: example, name: 'bot' } });
  expect(files(made)).toEqual(['.gitignore', 'AGENTS.md', 'browser.ts', 'public/index.html', 'schema.ts', 'server/tsconfig.json', 'tsconfig.json']);
  expect(readFileSync(join(made, 'public/index.html'), 'utf8')).toBe('<!doctype html><title>Бот &#60;команды&#62; $&#38; $1</title><p>бот</p>');
  expect(readFileSync(join(made, 'tsconfig.json'), 'utf8')).toBe(readFileSync(join(TEMPLATE_DIR, 'tsconfig.json'), 'utf8'));
  expect(readFileSync(join(made, 'AGENTS.md'), 'utf8')).not.toContain('не из примера');
  expect(() => scaffold(made, { name: 'x', example: { dir: example, name: 'bot' } })).toThrow(/уже есть .*browser\.ts/);
});

test('--from docs-vacations: имя папки примера тоже подходит, название из примера', async () => {
  const made = tmp('create-from-docs');
  rmSync(made, { recursive: true, force: true });
  await create(made, { from: 'docs-vacations', install: () => {}, log: () => {} });
  const vacations = examples().find((e) => e.name === 'vacations')!;
  expect(JSON.parse(readFileSync(join(made, 'package.json'), 'utf8')).pachca).toEqual({ name: vacations.title });
  expect(readFileSync(join(made, 'index.html'), 'utf8')).toContain(`<title>${vacations.title}</title>`);
  expect(readFileSync(join(made, 'AGENTS.md'), 'utf8')).toContain('Начато с примера `vacations`');
});

test('неизвестный пример: UsageError до установки, папка не создана', async () => {
  const made = tmp('create-from-unknown');
  rmSync(made, { recursive: true, force: true });
  const installed: string[] = [];
  const e = await create(made, { from: 'nope', install: (d) => void installed.push(d), log: () => {} }).catch((e: unknown) => e);
  expect(e).toBeInstanceOf(UsageError);
  expect((e as Error).message).toBe(`Нет примера nope. Есть: ${LIST.map((x) => x.name).join(', ')}`);
  expect(existsSync(made)).toBe(false);
  expect(installed).toEqual([]);
});

test('bin: --list без папки, примеры по порядку в stdout', () => {
  const r = runBin(['--list']);
  expect(r.status).toBe(0);
  const lines = r.stdout.trim().split('\n');
  expect(lines.map((l) => l.split(' ')[0])).toEqual(LIST.map((e) => e.name));
  for (const [i, e] of examples().entries()) expect(lines[i]).toBe(`${e.name.padEnd(12)}${e.title}: ${e.description}`);
});

test('bin: -h показывает и примеры', () => {
  const r = runBin(['-h']);
  expect(r.status).toBe(0);
  expect(r.stderr).toContain('npm create @pachca/app@latest <папка> -- --name "Название" [--from <пример>]');
  expect(r.stderr).toContain('npm create @pachca/app@latest -- --list');
  for (const e of LIST) expect(r.stderr).toContain(`  ${e.name} `);
});

test('bin: --from неизвестного примера, код 2 и папки нет', () => {
  const made = tmp('create-from-bin-nope');
  rmSync(made, { recursive: true, force: true });
  const r = runBin([made, '--from', 'nope']);
  expect(r.status).toBe(2);
  expect(r.stderr).toContain(`Нет примера nope. Есть: ${LIST.map((x) => x.name).join(', ')}`);
  expect(r.stderr).toContain('npm create @pachca/app@latest <папка>');
  expect(existsSync(made)).toBe(false);
});

test('bin: --from, следующие шаги с просмотром', () => {
  const made = tmp('create-from-bin');
  rmSync(made, { recursive: true, force: true });
  const r = runBin([made, '--from', 'vacations', '--name', 'Дежурства']);
  expect(r.status, r.stderr).toBe(0);
  const title = examples().find((e) => e.name === 'vacations')!.title;
  expect(r.stderr).toContain(`, из примера «${title}»`);
  expect([...r.stderr.matchAll(/npx pachca-app (\S+(?: --mode staging)?)/g)].map((m) => m[1])).toEqual(['check', 'preview', 'ship']);
  expect(r.stderr).toContain('\n\nКак устроено приложение');
  expect(r.stderr).not.toContain('manifest.ts');
  expect(readFileSync(join(made, 'index.html'), 'utf8')).toContain('<title>Дежурства</title>');
});
