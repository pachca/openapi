import { build } from '@pachca/app-sdk/build';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { copy, patch } from './apps.js';
import { memory } from './memory.js';

// Код страницы «Помощник по событию и расписанию». Типы и сборку проверяет docs.test.ts, здесь поведение: цикл с настоящей
// библиотекой, а вместо модели, GitHub, Пачки и Metabase ответы теста. Наружу ничего не уходит.
const maria = { id: '7', audiences: ['analysts'] };
const timur = { id: '12', audiences: ['analysts'] };
const REPO = 'https://api.github.com/repos/romashka/shop';
const DAY = 86_400_000;

type Reply = object | ((signal: AbortSignal) => object | Promise<object>);
const completion = (message: object, finish: string, total = 1000) => ({
  id: 'c1', object: 'chat.completion', created: 1, model: 'example-model',
  choices: [{ index: 0, message: { role: 'assistant', content: null, ...message }, finish_reason: finish }],
  usage: { prompt_tokens: total - 100, completion_tokens: 100, total_tokens: total },
});
const says = (content: string) => completion({ content }, 'stop');
const uses = (name: string, args: object, total?: number) =>
  completion({ tool_calls: [{ id: `call_${name}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, 'tool_calls', total);
/** Сервис молчит, пока запрос не закроют. */
const silence = (signal: AbortSignal) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

/** Ответы модели по порядку, последний повторяется. */
let replies: Reply[] = [];
let asked: any[] = [];
let github: { method: string; path: string; body?: any }[] = [];
/** Опубликованные ревью: GitHub их помнит, даже если приложение не узнало об этом. */
let published: { body: string; html_url: string; commit_id: string }[] = [];
let publish: () => 'ok' | 'lost before' | 'lost after' | 'refused' = () => 'ok';
let pulls: object[] = [];
let diff = '';
let pachca: { side: string; method: string; path: string; query?: any; body?: any }[] = [];
let refusePosts = false;
/** Отказы Пачки на правку сообщения по порядку, дальше она проходит. */
let refuseEdits: number[] = [];
let metabase: { side: string; fn: string; args: any; options: any }[] = [];
let sql: () => unknown = () => ({ columns: ['orders'], rows: [['1284']] });

const reply = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

async function outsideFetch(url: string, init?: RequestInit): Promise<Response> {
  init?.signal?.throwIfAborted();
  if (url.startsWith('https://ai.example.com/v1/')) {
    asked.push(JSON.parse(init!.body as string));
    const next = replies[Math.min(asked.length, replies.length) - 1]!;
    return reply(typeof next === 'function' ? await next(init!.signal!) : next);
  }
  if (!url.startsWith('https://api.github.com/')) throw new Error(`хост не объявлен: ${url}`);
  // Как настоящий fetch: «..» в пути схлопывается до запроса
  const { href } = new URL(url);
  const path = href.replace(REPO, '');
  github.push({ method: init?.method ?? 'GET', path, body: init?.body && JSON.parse(init.body as string) });
  if (path.startsWith('/compare/')) return reply(diff);
  if (path.startsWith('/pulls?')) return reply(pulls);
  if (path.startsWith('/contents/src/cart.ts?')) return reply('export const cart = [];');
  if (path.startsWith('/contents/logo.png?')) return reply('\u0089PNG\r\n\u0000\u0000');
  if (path.startsWith('/contents/broken.ts?')) return reply({ message: 'Server Error' }, 500);
  if (path.startsWith('/contents/slow.ts?')) return silence(init!.signal!);
  if (path.startsWith('/contents/?')) return reply([{ path: 'src', type: 'dir', size: 0, url: 'лишнее' }]);
  if (/^\/pulls\/\d+\/reviews/.test(path)) {
    if (init?.method !== 'POST') return reply(published);
    const outcome = publish();
    if (outcome === 'refused') return reply({ message: 'Validation Failed' }, 422);
    if (outcome !== 'lost before') published.push({ ...JSON.parse(init.body as string), html_url: `https://github.com/romashka/shop/pull/218#${published.length + 1}` });
    if (outcome !== 'ok') throw new Error('связь оборвалась');
    return reply(published.at(-1));
  }
  return reply({ message: 'Not Found' }, 404);
}

let dir = '';
beforeAll(async () => {
  dir = copy('docs-model-jobs', 'model-jobs');
  patch(dir, 'server/lib/model.ts', 'CHECK_MS = 3_000', 'CHECK_MS = 20'); // остановку в тесте замечают сразу
  await build(dir, { skipCheck: true, log: () => {} });
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 6, 0) });
  [replies, asked, github, published, pulls, pachca, metabase] = [[], [], [], [], [], [], []];
  publish = () => 'ok';
  sql = () => ({ columns: ['orders'], rows: [['1284']] });
  refusePosts = false;
  refuseEdits = [];
  diff = '-  return total;\n+  return total * discount;';
});
afterEach(() => void vi.useRealTimers());

const open = () =>
  memory(dir, {
    fetch: outsideFetch,
    pachca: ({ method, path, query, body }, side) => {
      pachca.push({ side, method, path, query, body });
      if (path === '/tasks') return { status: 200, data: { data: [{ id: 1, content: 'Счёт поставщику', due_at: '2026-12-21T12:00:00.000Z', priority: 1, status: 'undone', chat_id: 5 }], meta: { paginate: {} } } };
      if (path === '/profile') return { status: 200, data: { data: { id: 90, first_name: 'Аналитик', nickname: 'analyst', bot: true } } };
      if (path.startsWith('/users/')) return { status: 200, data: { data: { id: 1, bot: path === '/users/55' } } };
      if (path.endsWith('/thread')) return { status: 201, data: { data: { id: 300, chat_id: 301 } } };
      if (method === 'PUT' && refuseEdits.length) return { status: refuseEdits.shift()!, data: { errors: [{ code: 'refused', message: 'Отказ' }] } };
      if (refusePosts && method === 'POST') return { status: 403, data: { errors: [{ code: 'forbidden', message: 'Нет доступа' }] } };
      return { status: method === 'POST' ? 201 : 200, data: { data: { id: 700 + pachca.length } } };
    },
    apps: (app, side, fn, args, options) => {
      metabase.push({ side, fn: `${app}:${fn}`, args, options });
      return fn === 'reports.tables' ? [{ table: 'orders', columns: ['id', 'created_at', 'total'], about: 'Заказы' }] : sql();
    },
  });
type App = Awaited<ReturnType<typeof open>>;
const drain = async (app: App) => {
  while (await app.next());
};
/** Что модель прочитала на последнем шаге: результат инструмента или сообщение. */
const read = (call = asked.length - 1) => asked[call].messages.at(-1).content as string;
const sent = () => pachca.filter((call) => call.method === 'POST' && call.path === '/messages').map((call) => call.body.message);

describe('ревью по вебхуку GitHub', () => {
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const pull = (sha = 'aaa1111', fields: object = {}) => ({
    number: 218, title: 'Скидка в корзине', draft: false, updated_at: at(0), head: { sha }, base: { sha: 'base000' }, ...fields,
  });
  const hook = (app: App, body: object) => app.event('reviews.github', { headers: {}, body: { action: 'synchronize', repository: { full_name: 'romashka/shop' }, pull_request: pull(), ...body } });

  test('читает изменения и файл, публикует один комментарий, повтор доставки второго не даёт', async () => {
    const app = await open();
    replies = [uses('readFile', { path: 'src/cart.ts' }), says('Скидка применяется дважды: src/cart.ts, строка 1.')];
    await hook(app, { action: 'opened' });
    await hook(app, {});
    await drain(app);
    await hook(app, { action: 'reopened' });
    await drain(app);
    expect(asked[0].messages.at(-1).content).toContain('+  return total * discount;');
    expect(read()).toContain('export const cart = [];');
    expect(published).toHaveLength(1);
    expect(github.find((call) => call.method === 'POST')!.body).toMatchObject({ commit_id: 'aaa1111', event: 'COMMENT', body: expect.stringContaining('Скидка применяется дважды') });
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'done', url: published[0]!.html_url, attempts: 1, tokens: 2000 });
  });

  test.each([
    ['пробный запрос', { action: undefined, pull_request: undefined }],
    ['черновик', { pull_request: pull('aaa1111', { draft: true }) }],
    ['закрытие', { action: 'closed' }],
    ['другой репозиторий', { repository: { full_name: 'romashka/secrets' } }],
  ])('%s ревью не запускает', async (_, body) => {
    const app = await open();
    await hook(app, body);
    expect(app.rows('reviews')).toEqual([]);
    expect(app.pending()).toEqual([]);
  });

  test('модель видит только свой репозиторий: пути наружу не уходят', async () => {
    const app = await open();
    const paths = ['../../romashka/secrets/contents/key', 'src/../../../x', '/etc/passwd', '', 'src//a', '%2e%2e/%2e%2e/secrets', 'a?ref=main', 'a#b'];
    replies = [...paths.map((path) => uses('readFile', { path })), uses('listFiles', { dir: '..' }), uses('listFiles', { dir: '' }), says('Замечаний нет.')];
    await hook(app, {});
    await drain(app);
    for (const { path } of github) expect(path).toMatch(/^\/(compare|contents|pulls)\//); // чужой адрес остался бы целиком, с https
    const contents = github.filter((call) => call.path.startsWith('/contents/')).map((call) => call.path);
    expect(contents).toEqual([
      '/contents/%252e%252e/%252e%252e/secrets?ref=aaa1111',
      '/contents/a%3Fref%3Dmain?ref=aaa1111',
      '/contents/a%23b?ref=aaa1111',
      '/contents/?ref=aaa1111',
    ]);
    expect(read()).toBe(JSON.stringify([{ path: 'src', type: 'dir', size: 0 }]));
  });

  test('большие изменения модель читает с начала, остальное не скачивается', async () => {
    const app = await open();
    diff = 'строка\n'.repeat(50_000);
    replies = [says('Замечаний нет.')];
    await hook(app, {});
    await drain(app);
    expect(read(0).length).toBeLessThan(61_000);
    expect(read(0)).toContain('[дальше обрезано]');
  });

  test.each([
    ['до комментария', 'lost before', 2],
    ['после комментария', 'lost after', 1],
  ] as const)('связь оборвалась %s: ревью одно', async (_, outcome, calls) => {
    const app = await open();
    replies = [says('Замечаний нет.')];
    publish = () => (asked.length === 1 && published.length === 0 ? outcome : 'ok');
    await hook(app, {});
    await drain(app);
    expect(app.rows('reviews')[0]).toMatchObject({ state: 'working' });
    await app.call('reviews.catchUp', {}, maria);
    await drain(app);
    expect(published).toHaveLength(1);
    expect(asked).toHaveLength(calls);
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'done', attempts: 2 });
  });

  test('после трёх попыток больше не запускается', async () => {
    const app = await open();
    replies = [says('Замечаний нет.')];
    publish = () => 'refused';
    await hook(app, {});
    for (let i = 0; i < 5; i++) {
      await drain(app);
      await app.call('reviews.catchUp', {}, maria);
    }
    expect(asked).toHaveLength(3);
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'failed', attempts: 3 });
  });

  test('новый коммит отменяет ревью прошлого, даже если модель уже работает', async () => {
    const app = await open();
    replies = [
      async () => {
        await hook(app, { pull_request: pull('bbb2222') });
        return uses('readFile', { path: 'src/cart.ts' });
      },
      says('Замечаний нет.'),
    ];
    await hook(app, {});
    await drain(app);
    expect(github.some((call) => call.path.startsWith('/contents/'))).toBe(false);
    expect(published.map((review) => review.commit_id)).toEqual(['bbb2222']);
    expect(app.rows('reviews').map((row) => row.state)).toEqual(['skipped', 'done']);
  });

  test('пропущенный вебхук: расписание находит свежие запросы на слияние', async () => {
    const app = await open();
    pulls = [pull('ccc3333', { updated_at: at(-60_000) }), pull('ddd4444', { number: 219, draft: true, updated_at: at(-60_000) }), pull('eee5555', { number: 100, updated_at: at(-2 * DAY) })];
    replies = [says('Замечаний нет.')];
    await app.call('reviews.catchUp', {}, maria);
    await app.call('reviews.catchUp', {}, maria);
    await drain(app);
    expect(published.map((review) => review.commit_id)).toEqual(['ccc3333']);
  });

  test('после установки приложение не проверяет запросы на слияние, которые меняли до неё', async () => {
    const app = await open();
    await app.db.insert('_schedules', { source: 'code', name: 'watch', actor: '', state: 'active' });
    pulls = [pull('ccc3333', { updated_at: at(-60_000) }), pull('ddd4444', { number: 219, updated_at: at(60_000) })];
    await app.call('reviews.catchUp', {}, maria);
    expect(app.rows('reviews').map((row) => row.sha)).toEqual(['ddd4444']);
  });

  test('событие о прошлом коммите пришло после нового: проверяется новый', async () => {
    const app = await open();
    replies = [says('Замечаний нет.')];
    await hook(app, { pull_request: pull('new2222', { updated_at: at(1000) }) });
    await hook(app, { pull_request: pull('old1111') });
    pulls = [pull('new2222', { updated_at: at(1000) })];
    await app.call('reviews.catchUp', {}, maria);
    await drain(app);
    expect(app.rows('reviews')).toMatchObject([{ sha: 'new2222', state: 'done' }]);
    expect(published.map((review) => review.commit_id)).toEqual(['new2222']);
  });

  test('ветку вернули на прежний коммит: его ревью снова нужно, но второй раз не публикуется', async () => {
    const app = await open();
    replies = [says('Замечаний нет.')];
    for (const [i, sha] of ['aaa1111', 'bbb2222', 'aaa1111'].entries()) await hook(app, { pull_request: pull(sha, { updated_at: at(i * 1000) }) });
    await drain(app);
    expect(app.rows('reviews').map(({ sha, state }) => [sha, state])).toEqual([['aaa1111', 'done'], ['bbb2222', 'skipped']]);
    await hook(app, { pull_request: pull('bbb2222', { updated_at: at(3000) }) });
    await hook(app, { pull_request: pull('aaa1111', { updated_at: at(4000) }) });
    await drain(app);
    expect(published.map((review) => review.commit_id)).toEqual(['aaa1111']);
  });

  test('связь оборвалась после комментария на последней попытке: ревью нашлось в GitHub', async () => {
    const app = await open();
    replies = [says('Замечаний нет.')];
    publish = () => (asked.length < 3 ? 'lost before' : 'lost after');
    await hook(app, {});
    for (let i = 0; i < 4; i++) {
      await drain(app);
      await app.call('reviews.catchUp', {}, maria);
    }
    expect(asked).toHaveLength(3);
    expect(published).toHaveLength(1);
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'done', url: published[0]!.html_url, attempts: 3 });
  });

  test('последнее, двенадцатое обращение отвечает без инструментов, а вызовов инструментов не больше десяти', async () => {
    const app = await open();
    replies = [uses('readFile', { path: 'src/cart.ts' })];
    await hook(app, {});
    await drain(app);
    expect(asked.map((body) => body.tool_choice === 'none')).toEqual([...Array(11).fill(false), true]);
    expect(github.filter((call) => call.path.startsWith('/contents/'))).toHaveLength(10);
  });

  test('после предела токенов модель отвечает без инструментов, и новой попытки нет', async () => {
    const app = await open();
    replies = [uses('readFile', { path: 'src/cart.ts' }, 150_000), says('Успел посмотреть корзину.')];
    publish = () => 'refused';
    await hook(app, {});
    for (let i = 0; i < 3; i++) {
      await drain(app);
      await app.call('reviews.catchUp', {}, maria);
    }
    expect(asked.map((body) => body.tool_choice === 'none')).toEqual([false, true]);
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'failed', attempts: 1, tokens: 151_000 });
  });

  test('картинку модель не читает, а причину сбоя инструмента видно на экране', async () => {
    const app = await open();
    replies = [uses('readFile', { path: 'broken.ts' }), uses('readFile', { path: 'logo.png' }), says('Замечаний нет.')];
    await hook(app, {});
    await drain(app);
    expect(read(1)).toContain('Можно попробовать ещё раз');
    expect(read(1)).not.toContain('500'); // подробностей модель не видит
    expect(read(2)).toContain('не текстовый');
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'done', problem: 'readFile: Error: GitHub ответил 500' });
  });

  test.each([
    ['модель молчит', () => [silence]],
    ['инструмент ждёт ответа GitHub', () => [uses('readFile', { path: 'slow.ts' }), says('Лишнее')]],
  ])('«Остановить», пока %s: запрос закрывается, комментария нет, само ревью не возобновится', async (_, answers) => {
    const app = await open();
    replies = answers();
    await hook(app, {});
    const work = drain(app);
    const slow = answers().length > 1;
    await vi.waitFor(() => expect(slow ? github.some((call) => call.path.startsWith('/contents/slow.ts')) : asked.length === 1).toBe(true));
    await app.call('reviews.stop', { id: app.rows('reviews')[0]!._id }, maria);
    await work;
    await hook(app, {});
    await app.call('reviews.catchUp', {}, maria);
    expect(app.pending()).toEqual([]);
    expect(asked).toHaveLength(1);
    expect(published).toEqual([]);
    expect((await app.call('reviews.list', {}, maria))[0]).toMatchObject({ state: 'stopped' });
  });

  test('в день не больше 30 ревью, остальные на следующий день находит расписание', async () => {
    const app = await open();
    for (let number = 1; number <= 31; number++) await hook(app, { pull_request: pull(`sha${number}`, { number }) });
    expect(app.rows('reviews')).toHaveLength(30);
    pulls = [pull('sha31', { number: 31 })];
    vi.setSystemTime(Date.now() + DAY - 3_600_000);
    await app.call('reviews.catchUp', {}, maria);
    expect(app.rows('reviews').at(-1)).toMatchObject({ pr: 31, state: 'working' });
  });
});

describe('личная сводка', () => {
  const on = (app: App, person = maria, hour = 9, timezone = 'Europe/Moscow') => app.call('digest.turnOn', { hour, timezone }, person);

  test('читает напоминания того, чьё расписание, и пишет ему лично', async () => {
    const app = await open();
    await on(app);
    await on(app, timur);
    replies = [uses('myTasks', { query: { status: 'undone' } }), says('Просрочен счёт поставщику.')];
    await app.fire('digest'); // расписание Марии, оно создано первым
    await drain(app);
    const tasks = pachca.find((call) => call.path === '/tasks')!;
    expect(tasks).toMatchObject({ side: 'user', query: { status: 'undone', 'performer_ids[]': ['7'], limit: '50' } });
    expect(JSON.parse(read())).toEqual({ data: [{ content: 'Счёт поставщику', dueAt: '2026-12-21T12:00:00.000Z', priority: 1, status: 'undone' }] });
    expect(asked[0].tools[0].function.description).toMatch(/^Напоминания сотрудника, до 50\n\nВозвращает: data\.content \(/);
    expect(sent()).toEqual([{ entity_type: 'user', entity_id: 7, content: 'Просрочен счёт поставщику.' }]);
    expect(app.rows('runs')).toMatchObject([{ kind: 'digest', owner: '7', attempts: 1, tokens: 2000, maxSteps: 4 }]);
  });

  test('чужие напоминания модель не попросит: такого поля у инструмента нет', async () => {
    const app = await open();
    await on(app);
    replies = [uses('myTasks', { query: { status: 'undone', performerIds: [12] } }), says('Не вышло.')];
    await app.fire('digest');
    await drain(app);
    expect(pachca.some((call) => call.path === '/tasks')).toBe(false);
    expect(read()).toContain('performerIds');
  });

  test('сотрудник отозвал доступ посреди работы: сводка не уходит', async () => {
    const app = await open();
    await on(app);
    replies = [
      async () => {
        await app.revoke(maria);
        return uses('myTasks', { query: {} });
      },
      says('Лишнее'),
    ];
    await app.fire('digest');
    await drain(app);
    expect(asked).toHaveLength(1);
    expect(pachca).toEqual([]);
    expect(app.rows('_scheduled')).toMatchObject([{ state: 'failed', errorCode: 'consent_required' }]);
    expect(await app.call('digest.mine', {}, maria)).toMatchObject({ on: false, reason: 'consent_required' });
    await on(app);
    expect(await app.call('digest.mine', {}, maria)).toMatchObject({ on: true });
  });

  test('сводка одна на день сотрудника, даже если он поменял час и в UTC уже другая дата', async () => {
    const app = await open();
    await on(app, maria, 9, 'Asia/Vladivostok');
    replies = [says('Напоминаний нет.')];
    const morning = Date.UTC(2026, 11, 22, 23, 0); // во Владивостоке 23 декабря, 9:00
    for (const [hour, at] of [[9, morning], [11, morning + 2 * 3_600_000], [9, morning + DAY]] as const) {
      await on(app, maria, hour, 'Asia/Vladivostok');
      vi.setSystemTime(at);
      await app.fire('digest');
      await drain(app);
    }
    expect(app.rows('runs').map((row) => row.day)).toEqual(['2026-12-23', '2026-12-24']);
    expect(sent()).toHaveLength(2);
    expect(asked[0].messages.at(-1).content).toContain('23 декабря 2026 г. в 09:00');
  });

  test('модель не закончила сводку за четыре обращения: сотруднику ничего не приходит', async () => {
    const app = await open();
    await on(app);
    replies = [uses('myTasks', { query: {} })];
    await app.fire('digest');
    await drain(app);
    expect(asked.map((body) => body.tool_choice === 'none')).toEqual([false, false, false, true]);
    expect(sent()).toEqual([]);
    expect(app.rows('_scheduled')).toMatchObject([{ state: 'failed' }]);
  });

  test('сводка одна в день, а выключенная не приходит', async () => {
    const app = await open();
    await on(app);
    replies = [says('Напоминаний нет.')];
    for (let i = 0; i < 2; i++) {
      await app.fire('digest');
      await drain(app);
    }
    expect(sent()).toHaveLength(1);
    await app.call('digest.turnOff', {}, maria);
    expect(app.rows('_schedules')).toEqual([]);
  });
});

describe('обращение в чате', () => {
  let message = 100;
  const write = (app: App, content: string, fields: object = {}) =>
    app.event('chat.onMessage', { id: ++message, entity_type: 'user', entity_id: 7, chat_id: 40, user_id: 7, content, application: null, ...fields });
  const SQL = "SELECT count(*) AS orders FROM orders WHERE created_at >= '2026-12-01'";
  const ready = [uses('tables', {}), uses('prepareSql', { sql: SQL }), says('В декабре 1284 заказа.')];
  const row = (app: App) => app.rows('questions').at(-1)!;
  const card = async (app: App, person = maria) => JSON.stringify(await app.call('chat.card', { id: row(app)._id }, person));

  test('модель готовит запрос, выполняет его спросивший, ответ видит только он', async () => {
    const app = await open();
    replies = ready;
    await write(app, 'Сколько заказов в декабре?');
    await drain(app);
    expect(row(app)).toMatchObject({ state: 'draft', round: 1, sql: SQL });
    expect(asked).toHaveLength(2); // после запроса модель ждёт решения
    expect(metabase.map(({ side, fn }) => [side, fn])).toEqual([['bot', 'metabase:reports.tables']]);
    expect(await card(app)).toContain('Выполнить');

    const { _id: id } = row(app);
    await expect(app.call('chat.run', { id, round: 1 }, timur)).rejects.toMatchObject({ code: 'forbidden' });
    await app.call('chat.run', { id, round: 1 }, maria);
    await expect(app.call('chat.run', { id, round: 1 }, maria)).rejects.toMatchObject({ code: 'changed' });
    await drain(app);
    expect(metabase.at(-1)).toMatchObject({ side: 'user', fn: 'metabase:reports.sql', args: { sql: SQL } });
    expect(read()).toContain('1284');
    expect(await card(app)).toContain('В декабре 1284 заказа.');
    const foreign = await card(app, timur);
    expect(foreign).not.toContain('1284');
    expect(foreign).not.toContain('SELECT');
    expect(sent()).toHaveLength(1); // в чате только карточка
    expect(app.rows('runs')).toMatchObject([{ kind: 'chat', owner: '7', attempts: 2, tokens: 3000 }]);
  });

  test('«Показать всем»: один раз, решает спросивший, после отказа Пачки кнопка возвращается', async () => {
    const app = await open();
    replies = [says('Я отвечаю на вопросы о заказах.')];
    await write(app, 'Что ты умеешь?');
    await drain(app);
    const { _id: id } = row(app);
    await expect(app.call('chat.share', { id }, timur)).rejects.toMatchObject({ code: 'forbidden' });
    refusePosts = true;
    await app.call('chat.share', { id }, maria);
    expect(await card(app)).not.toContain('Показать всем');
    await drain(app);
    expect(await card(app)).toContain('Показать всем');
    refusePosts = false;
    const before = sent().length;
    await app.call('chat.share', { id }, maria);
    await app.call('chat.share', { id }, maria);
    await drain(app);
    expect(sent().slice(before)).toEqual([{ entity_id: 40, content: 'Я отвечаю на вопросы о заказах.' }]);
  });

  test('ошибка в запросе возвращается модели, исправленный запрос ждёт нового решения', async () => {
    const app = await open();
    replies = [uses('prepareSql', { sql: 'SELECT nope' }), uses('prepareSql', { sql: SQL }), says('В декабре 1284 заказа.')];
    await write(app, 'Сколько заказов?');
    await drain(app);
    const { _id: id } = row(app);
    sql = () => {
      throw Object.assign(new Error('столбца nope нет'), { isAppCallError: true, code: 'bad_sql', status: 400, app: 'metabase', fn: 'reports.sql' });
    };
    await app.call('chat.run', { id, round: 1 }, maria);
    await drain(app);
    expect(asked[1].messages.at(-1).content).toContain('столбца nope нет');
    expect(row(app)).toMatchObject({ state: 'draft', round: 2, sql: SQL });
    await expect(app.call('chat.run', { id, round: 1 }, maria)).rejects.toMatchObject({ code: 'changed' });
    await app.call('chat.decline', { id }, maria);
    await expect(app.call('chat.run', { id, round: 2 }, maria)).rejects.toMatchObject({ code: 'changed' });
    expect(metabase).toHaveLength(1);
  });

  test.each([
    ['timeout', 504, 'Metabase не ответил, нажмите ещё раз'],
    ['function_error', 500, 'Metabase не ответил, нажмите ещё раз'],
    ['rate_limited', 429, 'Metabase не ответил, нажмите ещё раз'],
    ['consent_required', 403, 'Откройте приложение Metabase и разрешите ему доступ'],
    ['not_in_audience', 403, 'Запросы к Metabase вам не открыты'],
    ['login_required', 400, 'Войдите в Metabase'],
  ])('Metabase отказал с %s: сотрудник видит причину, и следующее нажатие выполняет запрос', async (code, status, shown) => {
    const app = await open();
    replies = ready;
    await write(app, 'Сколько заказов в декабре?');
    await drain(app);
    const works = sql;
    sql = () => {
      throw Object.assign(new Error('Войдите в Metabase'), { isAppCallError: true, code, status, app: 'metabase', fn: 'reports.sql' });
    };
    const args = { id: row(app)._id, round: 1 };
    await expect(app.call('chat.run', args, maria)).rejects.toMatchObject({ isAppError: true, status: 409, message: shown });
    sql = works;
    await app.call('chat.run', args, maria);
    expect(metabase.filter((call) => call.fn === 'metabase:reports.sql')).toHaveLength(2);
    await drain(app);
    expect(row(app)).toMatchObject({ state: 'done' });
  });

  test('высота карточки меняется под запрос и ответ, сбой Пачки это не отменяет', async () => {
    const app = await open();
    replies = ready;
    await write(app, 'Сколько заказов в декабре?');
    const { message: id } = row(app);
    expect(id).toBeGreaterThan(700); // ответ ставится в очередь, когда сообщение уже есть
    refuseEdits = [502, 429];
    await drain(app);
    const heights = () => pachca.filter((call) => call.method === 'PUT').map((call) => [call.path, call.body.message.widget.height]);
    expect(heights()).toHaveLength(1);
    await app.pass(60_000);
    expect(refuseEdits).toEqual([]);
    expect(heights()).toHaveLength(3);
    const [path, draft] = heights().at(-1)!;
    expect([path, draft > sent()[0].widget.height]).toEqual([`/messages/${id}`, true]);

    refuseEdits = [404];
    await app.call('chat.run', { id: row(app)._id, round: 1 }, maria);
    await app.pass(60_000);
    expect(heights()).toHaveLength(4); // сообщение удалили: второй попытки нет
    expect(row(app)).toMatchObject({ state: 'done' });
  });

  test('карточка, у которой задание ещё не встало в очередь, пишет, что ответ готовится, а прерванная просит спросить снова', async () => {
    const app = await open();
    await app.call('chat.ask', { place: 40, owner: '7', text: 'Сколько заказов?' }, maria);
    expect(await card(app)).toContain('Готовлю запрос');
    vi.setSystemTime(Date.now() + 61_000);
    expect(await card(app)).toContain('задайте вопрос ещё раз');
  });

  test('«Остановить» в карточке: запрос к модели закрывается, ответа не будет', async () => {
    const app = await open();
    replies = [silence];
    await write(app, 'Сколько заказов в декабре?');
    expect(await card(app)).toContain('Остановить');
    expect(await card(app, timur)).not.toContain('Остановить');
    const { _id: id } = row(app);
    const work = drain(app);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await expect(app.call('chat.stop', { id }, timur)).rejects.toMatchObject({ code: 'forbidden' });
    await app.call('chat.stop', { id }, maria);
    await work;
    expect(row(app)).toMatchObject({ state: 'stopped' });
    expect(await card(app)).toContain('Вы остановили ответ');
    await expect(app.call('chat.stop', { id }, maria)).rejects.toMatchObject({ code: 'changed' });
  });

  test('длинный запрос не подготовить: сотрудник не увидел бы его целиком', async () => {
    const app = await open();
    replies = [uses('prepareSql', { sql: `SELECT ${'a, '.repeat(400)}b` }), says('Запрос слишком длинный.')];
    await write(app, 'Сколько заказов?');
    await drain(app);
    expect(read()).toContain('целиком');
    expect(row(app)).toMatchObject({ state: 'done', round: 0 });
  });

  test('в беседе отвечает только на упоминание, а в треде продолжает разговор с тем, кто его начал', async () => {
    const app = await open();
    replies = [says('Да.')];
    const chat = { entity_type: 'discussion', entity_id: 40 };
    const thread = { entity_type: 'thread', entity_id: 300, chat_id: 301 };
    await write(app, 'Коллеги, кто смотрел заказы?', chat);
    await write(app, 'Спросите @analyst_dev или почта a@analyst.ru', chat);
    await write(app, 'Команда `@analyst`', chat);
    expect(app.rows('questions')).toEqual([]);
    await write(app, '@Аналитик, ты тут?', chat);
    await drain(app);
    expect(row(app)).toMatchObject({ place: 301, state: 'done' });
    expect(sent().at(-1)).toMatchObject({ entity_id: 301, widget: { name: 'chat.card' } });
    await write(app, 'А за ноябрь?', thread);
    await drain(app);
    expect(asked.at(-1).messages.slice(-3).map((m: any) => m.content)).toEqual(['@Аналитик, ты тут?', 'Да.', 'А за ноябрь?']);
    await write(app, 'Мария, созвонимся?', { ...thread, user_id: 12 });
    expect(app.rows('questions')).toHaveLength(2);
    // Чужой разговор в том же треде модель не получает
    await write(app, '@analyst а у меня?', { ...thread, user_id: 12 });
    await drain(app);
    expect(asked.at(-1).messages.filter((m: any) => m.role === 'user').map((m: any) => m.content)).toEqual(['@analyst а у меня?']);
  });

  test('ботам, приложениям и стикерам не отвечает, в день не больше 20 вопросов', async () => {
    const app = await open();
    replies = [says('Да.')];
    await write(app, '@analyst привет', { user_id: 55 });
    await write(app, 'Сводка', { application: { id: 1, name: 'Отчёты' } });
    await write(app, '');
    expect(app.rows('questions')).toEqual([]);
    for (let i = 0; i < 21; i++) await write(app, `Вопрос ${i}`);
    expect(app.rows('questions')).toHaveLength(20);
    expect(sent().at(-1).content).toContain('закончились');
  });
});

// Второе приложение страницы: открывает запросы к Metabase другим
describe('приложение Metabase', () => {
  let bi = '';
  beforeAll(async () => {
    bi = copy('docs-metabase', 'metabase');
    await build(bi, { skipCheck: true, log: () => {} });
  });
  const run = async (answer: object, status = 202) => {
    const asked: { url: string; body: any }[] = [];
    const app = await memory(bi, {
      fetch: async (url, init) => {
        asked.push({ url, body: JSON.parse(init!.body as string) });
        return reply(answer, status);
      },
    });
    return { asked, result: await app.call('reports.sql', { sql: 'SELECT 1' }, maria).catch((e) => e) };
  };

  test('отдаёт до 200 строк текстом', async () => {
    const { asked, result } = await run({ status: 'completed', data: { cols: [{ name: 'city' }, { name: 'orders' }], rows: Array.from({ length: 300 }, () => [null, 5]) } });
    expect(asked).toEqual([{ url: 'https://bi.example.com/api/dataset', body: { database: 2, type: 'native', native: { query: 'SELECT 1' } } }]);
    expect(result.columns).toEqual(['city', 'orders']);
    expect(result.rows).toHaveLength(200);
    expect(result.rows[0]).toEqual(['', '5']);
  });

  test('ошибка в запросе это отказ bad_sql, а сбой Metabase отказом не считается', async () => {
    expect((await run({ status: 'failed', error: 'column "nope" does not exist', data: { cols: [], rows: [] } })).result).toMatchObject({ isAppError: true, code: 'bad_sql', message: 'column "nope" does not exist' });
    expect((await run({}, 401)).result).not.toHaveProperty('isAppError');
  });
});
