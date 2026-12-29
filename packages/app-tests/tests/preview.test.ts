import { build } from '@pachca/app-sdk/build';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { copy, json, patch, tmp } from './apps.js';

// `npx pachca-app preview` на копиях docs-vacations: сервер, сверка preview.ts с функциями, исходники версии и снимки.
const bin = join(dirname(createRequire(import.meta.url).resolve('@pachca/app-sdk/package.json')), 'dist', 'cli', 'bin.js');
const ENV = { NO_COLOR: '1', CI: '1', BROWSER: 'none' };

type Run = { code: number | null; stdout: string; stderr: string };
/**
 * Команда асинхронно: пока она идёт, процесс тестов отвечает vitest. С spawnSync снимки подряд держали его больше минуты,
 * и vitest падал с «Timeout calling "onTaskUpdate"» при всех пройденных тестах.
 */
const run = (dir: string, args: string[], env: Record<string, string | undefined> = {}): Promise<Run> =>
  new Promise((done) => {
    execFile(process.execPath, [bin, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...ENV, ...env }, timeout: 110_000, maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
      done({ code: error ? (typeof error.code === 'number' ? error.code : null) : 0, stdout, stderr }),
    );
  });
const shown = (r: Run) => `${r.stdout}\n${r.stderr}`;

describe('preview: экраны в браузере', () => {
  test('адрес стенда в stdout, документ со стенд-ином Пачки первым, папка свободна, Ctrl+C завершает с кодом 0', async () => {
    const dir = copy('docs-vacations', 'preview-serve');
    const child = spawn(process.execPath, [bin, 'preview'], { cwd: dir, env: { ...process.env, ...ENV } });
    let stdout = '';
    let stderr = '';
    child.stderr.on('data', (d: Buffer) => (stderr += d));
    const exited = new Promise<number | null>((done) => child.on('exit', (code) => done(code)));
    try {
      const url = await new Promise<string>((done, fail) => {
        child.stdout.on('data', (d: Buffer) => {
          stdout += d;
          if (stdout.includes('\n')) done(stdout.trim());
        });
        child.on('exit', () => fail(new Error(`preview завершился: ${stderr}`)));
      });
      expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/_pachca\/stand\/$/);
      const origin = new URL(url).origin;

      const stand = await fetch(url);
      expect(stand.status).toBe(200);
      expect(await stand.text()).toContain('<title>Отпуска · просмотр</title>');

      const page = await fetch(`${origin}/`);
      expect(page.headers.get('content-security-policy')).toContain("script-src 'self'");
      expect(await page.text()).toMatch(/^<!doctype html><script src="\/_pachca\/sdk\.js" data-mode="serve"><\/script>/i);
      const sdk = await fetch(`${origin}/_pachca/sdk.js`);
      expect(sdk.status).toBe(200);
      expect(sdk.headers.get('content-type')).toContain('javascript');
      // адрес экрана без файла: тот же документ, его откроет роутер приложения
      expect(await (await fetch(`${origin}/x/y`)).text()).toContain('/_pachca/sdk.js');
      expect((await fetch(`${origin}/assets/nope.js`)).status).toBe(404);

      // сервер работает, папка свободна: check не ждёт замка
      const checked = await run(dir, ['check']);
      expect(checked.code, shown(checked)).toBe(0);
    } finally {
      child.kill('SIGINT');
    }
    expect(await exited).toBe(0);
    expect(stderr).toContain('Ответы функций берутся из preview.ts. Приложение работает локально.');
    expect(stdout.trim().split('\n')).toHaveLength(1);
  });
});

describe('preview.ts сверяется с функциями', () => {
  test('переименованная функция: check и preview --shots с кодом 3 называют preview.ts, отчёта прошлого запуска нет', async () => {
    const dir = copy('docs-vacations', 'preview-drift');
    patch(dir, 'preview.ts', 'inRange: (range) =>', 'inRangeOld: (range) =>');
    // отчёт прошлого чистого запуска: после отказа проверки его быть не должно
    mkdirSync(join(dir, '.preview'), { recursive: true });
    writeFileSync(join(dir, '.preview', 'report.txt'), 'Снимков 1 в .preview, проблем нет. Код 0\n');
    writeFileSync(join(dir, '.preview', 'report.json'), '{"problems":0}\n');
    writeFileSync(join(dir, '.preview', 'calendar.panel.png'), 'png');
    for (const args of [['check'], ['preview', '--shots']]) {
      const r = await run(dir, args);
      expect(r.code, shown(r)).toBe(3);
      expect(r.stderr, args.join(' ')).toMatch(/preview\.ts[:(]\d+/);
    }
    expect(existsSync(join(dir, '.preview'))).toBe(false);
  });

  test('не папка приложения: preview --shots чужую .preview не стирает', async () => {
    const dir = tmp('preview-not-app');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, '.preview'), { recursive: true });
    writeFileSync(join(dir, '.preview', 'keep.txt'), 'своё\n');
    const r = await run(dir, ['preview', '--shots']);
    expect(r.code, shown(r)).toBe(3);
    expect(readFileSync(join(dir, '.preview', 'keep.txt'), 'utf8')).toBe('своё\n');
  });

  test('код из server/ в preview.ts: отказ с кодом 3, функции в просмотре не выполняются', async () => {
    const dir = copy('docs-vacations', 'preview-server-import');
    patch(dir, 'preview.ts', 'import { api } from "./_generated/api";', 'import { api } from "./_generated/api";\nimport "./server/vacations";');
    const r = await run(dir, ['preview', '--shots']);
    expect(r.code, shown(r)).toBe(3);
    expect(r.stderr).toMatch(/preview\.ts:3: не берите код из server\//);
  });

  test('исходники версии: preview.ts и его помощник из shared/, снимков нет', async () => {
    const dir = copy('docs-vacations', 'preview-sources');
    mkdirSync(join(dir, 'shared'), { recursive: true });
    writeFileSync(join(dir, 'shared/samples.ts'), 'export const names = ["Мария Белова"];\n');
    patch(dir, 'preview.ts', 'import { api } from "./_generated/api";', 'import { api } from "./_generated/api";\nimport { names } from "./shared/samples";\nvoid names;');
    mkdirSync(join(dir, '.preview'), { recursive: true });
    writeFileSync(join(dir, '.preview/calendar.panel.png'), 'png');
    await build(dir, { log: () => {} });
    const files: string[] = json(dir, 'sources.json');
    expect(files).toEqual(expect.arrayContaining(['preview.ts', 'shared/samples.ts', 'shared/dates.ts']));
    expect(files.filter((f) => f.startsWith('.preview'))).toEqual([]);
  });
});

// Без браузера на компьютере снимки пропускаются, в CI (PACHCA_PREVIEW_SHOTS=required) обязательны.
describe('preview --shots', () => {
  const required = process.env.PACHCA_PREVIEW_SHOTS === 'required';
  const dir = tmp('preview-shots');
  let first: Run;
  let browser = true;

  interface Report {
    browser: string;
    problems: number;
    shots: { name: string; views: { view: string; file: string; touch: boolean; problems: { kind: string; [k: string]: unknown }[] }[] }[];
  }
  const report = (d: string): Report => JSON.parse(readFileSync(join(d, '.preview', 'report.json'), 'utf8'));
  const width = (png: Buffer) => png.readUInt32BE(16);

  beforeAll(async () => {
    copy('docs-vacations', 'preview-shots');
    first = await run(dir, ['preview', '--shots', '--view', 'panel,phone']);
    browser = !(first.code === 1 && first.stderr.includes('нет браузера'));
    if (!browser && required) throw new Error(`PACHCA_PREVIEW_SHOTS=required, а браузера нет:\n${first.stderr}`);
  });

  /** Сломанная копия: правка, снимок calendar в нужных видах, проблемы по видам. */
  const broken = async (name: string, change: (d: string) => void, views = 'panel,phone') => {
    const d = copy('docs-vacations', `preview-broken-${name}`);
    change(d);
    const r = await run(d, ['preview', '--shots', 'calendar', '--view', views]);
    expect(r.code, shown(r)).toBe(3);
    const rep = report(d);
    return { r, rep, problems: (view: string) => rep.shots[0]!.views.find((v) => v.view === view)!.problems };
  };

  test('docs-vacations в 350 и на телефоне: 26 снимков, проблем нет, на телефоне касание', (ctx) => {
    if (!browser) return ctx.skip();
    expect(first.code, shown(first)).toBe(0);
    const rep = report(dir);
    expect(rep.problems).toBe(0);
    expect(rep.shots.map((s) => s.name)).toEqual(['calendar', 'pending', 'new', 'edit', 'approve', 'reject', 'rejected', 'rules', 'calendar-employee', 'person', 'empty', 'loading', 'error']);
    const pngs = readdirSync(join(dir, '.preview')).filter((f) => f.endsWith('.png'));
    expect(pngs.sort()).toEqual(rep.shots.flatMap((s) => [`${s.name}.panel.png`, `${s.name}.phone.png`]).sort());
    for (const shot of rep.shots)
      for (const v of shot.views) {
        expect(width(readFileSync(join(dir, v.file))), v.file).toBe(v.view === 'panel' ? 700 : 780);
        expect(v.touch, v.file).toBe(v.view === 'phone');
      }
    expect(first.stdout).toBe(readFileSync(join(dir, '.preview', 'report.txt'), 'utf8'));
    expect(first.stdout).toContain('Снимков 26 в .preview, проблем нет. Код 0');
  });

  test('второй запуск: тот же отчёт, кроме браузера', async (ctx) => {
    if (!browser) return ctx.skip();
    const before = { ...report(dir), browser: '' };
    const again = await run(dir, ['preview', '--shots', '--view', 'panel,phone']);
    expect(again.code, shown(again)).toBe(0);
    expect({ ...report(dir), browser: '' }).toEqual(before);
  });

  test('вёрстка шире экрана внутри страницы набора: overflow в 350 и 390, в окне 1100 нет', async (ctx) => {
    if (!browser) return ctx.skip();
    const { problems } = await broken('overflow', (d) => writeFileSync(join(d, 'src/styles.css'), `${readFileSync(join(d, 'src/styles.css'), 'utf8')}\n.pui-page-column { min-width: 480px; }\n`), 'panel,phone,window');
    expect(problems('panel').map((p) => p.kind)).toContain('overflow');
    expect(problems('phone').map((p) => p.kind)).toContain('overflow');
    expect(problems('window')).toEqual([]);
  });

  test('экран падает: ошибка на странице с местом в src/', async (ctx) => {
    if (!browser) return ctx.skip();
    const { problems } = await broken('throw', (d) =>
      patch(d, 'src/screens/Calendar.tsx', 'export function CalendarScreen() {', 'export function CalendarScreen() {\n  if (globalThis.location) throw new Error("сломано для проверки");'),
    );
    const console = problems('panel').filter((p) => p.kind === 'console');
    expect(console.length).toBeGreaterThan(0);
    expect(console.some((p) => String(p.message).includes('сломано для проверки') && /^src\/screens\/Calendar\.tsx:\d+:\d+$/.test(String(p.at)))).toBe(true);
  });

  test('шаг без кнопки: click с тем, что есть на экране', async (ctx) => {
    if (!browser) return ctx.skip();
    const { problems } = await broken('click', (d) => patch(d, 'preview.ts', '{ path: "/", name: "calendar" }', '{ path: "/", name: "calendar", click: ["Нет такой"] }'));
    expect(problems('panel')).toContainEqual(expect.objectContaining({ kind: 'click', step: 1, label: 'Нет такой', candidates: expect.arrayContaining(['Добавить']) }));
  });

  test('картинка с хоста не из manifest.browser: csp, как в Пачке', async (ctx) => {
    if (!browser) return ctx.skip();
    const { problems } = await broken('csp', (d) => patch(d, 'index.html', '<div id="root"></div>', '<img src="https://example.com/x.png" alt="" />\n    <div id="root"></div>'));
    expect(problems('panel')).toContainEqual(expect.objectContaining({ kind: 'csp', directive: expect.stringContaining('img-src'), blocked: expect.stringContaining('https://example.com/x.png') }));
  });

  test('запрос без примера: missing с именем функции', async (ctx) => {
    if (!browser) return ctx.skip();
    const { r, problems } = await broken('missing', (d) =>
      patch(d, 'preview.ts', '      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),\n', ''),
    );
    expect(problems('panel')).toContainEqual(expect.objectContaining({ kind: 'missing', name: 'people.me' }));
    expect(r.stdout).toContain('✖ нет примера: people.me');
  });

  test('пример падает: sample с текстом ошибки', async (ctx) => {
    if (!browser) return ctx.skip();
    const { problems } = await broken('sample', (d) => patch(d, 'preview.ts', 'hello: () => {},', 'hello: () => {\n        throw new Error("пример сломан");\n      },'));
    expect(problems('panel')).toContainEqual({ kind: 'sample', name: 'people.hello', message: 'пример сломан' });
  });

  test('аудитории: виджет и экран сотрудника вне аудитории функции это заглушка и отказ platform_not_in_audience, замечание в отчёте', async (ctx) => {
    if (!browser) return ctx.skip();
    const d = copy('docs-poll', 'preview-audiences');
    patch(d, 'server/card.ts', 'import { err, ok, v } from "@pachca/app-sdk/server";', 'import { audience, err, ok, v } from "@pachca/app-sdk/server";\n\nexport const voters = audience({ name: "Голосующие", docs: "Кто видит опросы" });');
    patch(d, 'server/card.ts', '  calls: [api.polls.get, api.polls.vote],', '  calls: [api.polls.get, api.polls.vote],\n  audiences: [voters],');
    patch(d, 'server/polls.ts', 'import { audienceOf,', 'import { voters } from "./card";\nimport { audienceOf,');
    patch(d, 'server/polls.ts', 'export const list = query({\n', 'export const list = query({\n  audiences: [voters],\n');
    patch(d, 'preview.ts', 'actor: { id: "1", role: "admin" },\n  data:', 'actor: { id: "1", role: "admin", audiences: ["voters"] },\n  data:');
    patch(d, 'preview.ts', '{ path: "/", name: "list" },', '{ path: "/", name: "list" },\n    { path: "/", name: "list-outsider", actor: { id: "6", role: "user" } },');
    const r = await run(d, ['preview', '--shots', 'list', 'list-outsider', 'message', 'message-vote', '--view', 'panel,widget']);
    expect(r.code, shown(r)).toBe(0);
    const rep = report(d);
    const notes = (name: string) => (rep.shots.find((s) => s.name === name)!.views[0] as unknown as { notes: string[] }).notes;
    const outside = (n: string) => n.startsWith('снимок как у сотрудника вне аудитории');
    expect(notes('list').some(outside)).toBe(false);
    expect(notes('message').some(outside)).toBe(false);
    expect(notes('list-outsider')).toContain('снимок как у сотрудника вне аудитории: polls.list открыта аудиториям voters, у сотрудника снимка аудиторий нет, вызов отклонён platform_not_in_audience');
    expect(notes('message-vote')).toContain('снимок как у сотрудника вне аудитории: виджет card.poll открыт аудиториям voters, у сотрудника снимка аудиторий нет, в чате на месте виджета заглушка');
    // Заглушка той же высоты, что у виджета: снимок не меньше карточки
    const message = rep.shots.find((s) => s.name === 'message')!.views[0]!;
    const stub = rep.shots.find((s) => s.name === 'message-vote')!.views[0]!;
    const height = (file: string) => readFileSync(join(d, file)).readUInt32BE(20);
    expect(height(stub.file)).toBe(height(message.file));
  });

  // На macOS и Windows браузеры ищутся по папкам программ, PATH их не прячет
  test.skipIf(process.platform !== 'linux')('браузера нет: код 1 и команда, которая его скачает', async () => {
    const d = copy('docs-vacations', 'preview-no-browser');
    const empty = tmp('preview-no-browser-cache');
    mkdirSync(empty, { recursive: true });
    const r = await run(d, ['preview', '--shots'], { PACHCA_APP_BROWSER: '/nonexistent', PLAYWRIGHT_BROWSERS_PATH: empty, PATH: '', HOME: empty });
    expect(r.code, shown(r)).toBe(1);
    expect(r.stderr).toContain('✖ снимки');
    expect(r.stderr).toContain('нет браузера');
    expect(r.stderr).toMatch(/npx -y playwright@[\d.]+ install chromium-headless-shell/);
    expect(r.stderr).toContain('PACHCA_APP_BROWSER=/nonexistent');
  });
});
