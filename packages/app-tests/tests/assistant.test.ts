import { build } from '@pachca/app-sdk/build';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { copy, patch } from './apps.js';
import { memory, type Outside } from './memory.js';

// Код страницы «ИИ-помощник в приложении». Типы и сборку проверяет docs.test.ts, здесь поведение: цикл с настоящими
// библиотеками, а вместо модели свой сервер, который отвечает потоком SSE в формате OpenAI. Наружу ничего не уходит.
const LIBRARIES = ['vercel', 'tanstack'] as const;
type Library = (typeof LIBRARIES)[number];
const DAY = 86_400_000;
const maria = { id: '7' };
const timur = { id: '12' };

const chunk = (delta: object, finish: string | null = null, usage?: object) =>
  `data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: 'example-model', choices: usage ? [] : [{ index: 0, delta, finish_reason: finish }], ...(usage && { usage }) })}\n\n`;
const finish = (reason: string, total = 1000) => [
  chunk({}, reason),
  chunk({}, null, { prompt_tokens: total - 100, completion_tokens: 100, total_tokens: total }),
  'data: [DONE]\n\n',
];
/** Модель отвечает текстом, по слову в части. */
const says = (text: string, reason = 'stop') => [...text.split(/(?<= )/).map((content) => chunk({ content })), ...finish(reason)];
/** Модель зовёт инструмент: аргументы приходят двумя частями. */
const uses = (name: string, args: object, total?: number) => {
  const json = JSON.stringify(args);
  return [
    chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call_${name}`, type: 'function', function: { name, arguments: json.slice(0, 5) } }] }),
    chunk({ tool_calls: [{ index: 0, function: { arguments: json.slice(5) } }] }),
    ...finish('tool_calls', total),
  ];
};
const LOOP = 'server/lib/loop.ts';
const BREAK = 'обрыв';
const SILENCE = 'тишина'; // связь держится, но от сервиса больше ничего не приходит
const long = says(Array.from({ length: 300 }, (_, i) => `слово${i} `).join(''));

/** Что модель ответит на каждое обращение: части потока, статус отказа или молчание. Последний ответ повторяется. */
let replies: (string[] | number | typeof SILENCE)[] = [];
let calls: { body: any; headers: IncomingHttpHeaders; sent: number; closed: boolean }[] = [];

const model = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const call = { body: JSON.parse(body), headers: req.headers, sent: 0, closed: false };
  calls.push(call);
  res.on('close', () => (call.closed = !res.writableFinished)); // соединение закрыли раньше конца ответа
  const reply = replies[Math.min(calls.length, replies.length) - 1]!;
  if (reply === SILENCE) return;
  if (typeof reply === 'number') {
    res.writeHead(reply, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'bad key' } }));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const part of reply) {
    if (res.destroyed) return;
    if (part === SILENCE) return;
    if (part === BREAK) return void res.destroy();
    res.write(part);
    call.sent++;
    vi.setSystemTime(Date.now() + 200); // часы теста идут вместе с ответом
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  res.end();
});

/** Как `ctx.fetch`: только объявленный хост, а заголовки объектом. Из `Headers` он не взял бы ничего. */
const fetchModel: Outside['fetch'] = async (url, init) => {
  if (!url.startsWith('https://ai.example.com/')) throw new Error(`хост не объявлен: ${url}`);
  const { port } = model.address() as AddressInfo;
  return fetch(url.replace('https://ai.example.com', `http://127.0.0.1:${port}`), { ...init, headers: { ...(init?.headers as Record<string, string>) } });
};

/** Копия примера, где отвечает выбранная библиотека: страница советует поменять ссылку в `ask`, `again` и `stop`. */
async function prepare(library: Library, name: string, change?: (dir: string) => void): Promise<string> {
  const dir = copy('docs-assistant', name);
  const file = join(dir, 'server/assistant.ts');
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll('vercel.answer', `${library}.answer`));
  patch(dir, LOOP, 'SAVE_MS = 1_000', 'SAVE_MS = 20'); // ответ в тесте идёт секунду, а не минуту
  change?.(dir);
  await build(dir, { skipCheck: true, log: () => {} });
  return dir;
}

const dirs = {} as Record<Library, string>;
const quiet = {} as Record<Library, string>; // то же, но тишину терпит полсекунды, а не минуту
const rare = {} as Record<Library, string>; // то же, но сохраняет текст раз в минуту: остановку замечает только проверка перед инструментом

beforeAll(async () => {
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  for (const library of LIBRARIES) {
    dirs[library] = await prepare(library, `assistant-${library}`);
    quiet[library] = await prepare(library, `assistant-${library}-quiet`, (dir) => patch(dir, LOOP, 'SILENCE_MS = 60_000', 'SILENCE_MS = 500'));
    rare[library] = await prepare(library, `assistant-${library}-rare`, (dir) => patch(dir, LOOP, 'SAVE_MS = 20', 'SAVE_MS = 60_000'));
  }
});

afterAll(() => {
  model.closeAllConnections();
  model.close();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 9, 10) });
  replies = [];
  calls = [];
});

afterEach(() => {
  vi.useRealTimers();
});

async function open(dir: string, outside: Outside = { fetch: fetchModel }) {
  const app = await memory(dir, outside);
  const cooler = await app.db.insert('requests', { owner: maria.id, title: 'Новый кулер', status: 'open', assignee: 31, assigneeName: 'Лев Ковалёв' });
  const foreign = await app.db.insert('requests', { owner: timur.id, title: 'Пропуск для гостя', status: 'open', assignee: 32, assigneeName: 'Анна Смирнова' });
  const run = () => app.rows('runs').at(-1)!;
  /** Вопрос и весь ответ на него. */
  const ask = async (question: string) => {
    const id = await app.call('assistant.ask', { question }, maria);
    await app.next();
    return id as number;
  };
  return { app, cooler, foreign, run, ask };
}

describe.each(LIBRARIES)('цикл: %s', (library) => {
  const find = uses('findRequests', { status: 'open' });

  test('модель читает заявки, готовит черновик и отвечает', async () => {
    const { app, cooler, run, ask } = await open(dirs[library]);
    replies = [
      find,
      [chunk({ content: 'Нашёл заявку.' }), ...uses('draftMessage', { request: cooler, text: 'Когда привезут кулер?' })],
      says('Подготовил сообщение исполнителю.'),
    ];
    await ask('Что с кулером?');

    expect(run()).toMatchObject({ text: 'Нашёл заявку.\n\nПодготовил сообщение исполнителю.', end: 'done', tokens: 3000 });
    expect(app.rows('drafts')).toMatchObject([{ request: cooler, text: 'Когда привезут кулер?', assignee: 31, state: 'waiting' }]);
    expect(app.pending()).toEqual([]); // само ничего не отправилось
    expect(calls).toHaveLength(3);
    const found = JSON.stringify(calls[1]!.body.messages.at(-1));
    expect(found).toContain('Новый кулер');
    expect(found).not.toContain('Пропуск для гостя');
    // предел ответа и заголовки библиотеки дошли до сервиса
    expect(calls[0]!.body).toMatchObject({ model: 'example-model', stream: true, max_tokens: 2000 });
    expect(calls[0]!.headers['content-type']).toBe('application/json');
  });

  test('чужую заявку инструмент не берёт, и модель узнаёт об отказе', async () => {
    const { app, foreign, run, ask } = await open(dirs[library]);
    replies = [uses('draftMessage', { request: foreign, text: 'Пропуск готов?' }), says('Такой заявки нет.')];
    await ask('Напиши по пропуску');
    expect(app.rows('drafts')).toEqual([]);
    expect(JSON.stringify(calls[1]!.body.messages.at(-1))).toContain('Такой заявки нет');
    expect(run()).toMatchObject({ end: 'done', text: 'Такой заявки нет.' });
  });

  test('аргументы не по описанию: модель узнаёт причину, до данных вызов не доходит', async () => {
    const { app, run, ask } = await open(dirs[library]);
    replies = [uses('draftMessage', { request: 'кулер', text: 'Когда?', to: 7 }), uses('findRequests', { status: 'все' }), says('Не получилось.')];
    await ask('Что с кулером?');
    const answers = calls.slice(1).map((call) => JSON.parse(call.body.messages.at(-1).content));
    expect(answers[0].error).toMatch(/request.*integer.*"?to"?/s);
    expect(answers[1]).toEqual({ error: 'Состояние бывает open или closed' });
    expect(app.rows('drafts')).toEqual([]);
    expect(run()).toMatchObject({ end: 'done' });
  });

  test('ответ идёт от имени сотрудника, а пределы записаны в вопросе', async () => {
    const { app, run, ask } = await open(dirs[library]);
    replies = [says('Да.')];
    await ask('Всё в порядке?');
    expect(run()).toMatchObject({ maxSteps: 6, maxTokens: 30_000, end: 'done' });
    expect(app.rows('_scheduled')).toMatchObject([{ as: 'user', actor: maria.id, state: 'success' }]);

    replies = [find, says('Лишнее')];
    calls = [];
    const id = await app.call('assistant.ask', { question: 'А теперь?' }, maria);
    await app.db.patch('runs', id, { maxSteps: 1 });
    await app.next();
    expect(calls.map((call) => call.body.tool_choice)).toEqual(['none']); // единственный шаг сразу отвечает
  });

  test.each([
    ['consent_required', 'failed'],
    ['access_changed', 'failed'],
    ['stopped', 'canceled'],
  ] as const)('доступ пропал посреди ответа (%s): нового действия и обращения к модели нет', async (code, state) => {
    const { app, cooler, run } = await open(dirs[library]);
    // Модель уже попросила инструмент, но её ответ ещё идёт: доступ пропадёт раньше, чем инструмент начнётся
    replies = [[...says('Сейчас посмотрю. ').slice(0, 2), ...long.slice(0, 60), ...uses('draftMessage', { request: cooler, text: 'Когда?' })], says('Лишнее')];
    await app.call('assistant.ask', { question: 'Что с кулером?' }, maria);
    const job = app.next();
    await vi.waitFor(() => expect(run().text).not.toBe(''), { timeout: 5000 });
    await app.revoke(maria, code);
    await job;
    expect(calls).toHaveLength(1);
    await vi.waitFor(() => expect(calls[0]!.closed).toBe(true));
    expect(app.rows('drafts')).toEqual([]);
    expect(run().text).toMatch(/^Сейчас посмотрю/);
    expect((await app.call('assistant.mine', {}, maria))[0]).toMatchObject({ state, code });
  });

  test('в следующем вопросе модель видит прошлый ответ', async () => {
    const { ask } = await open(dirs[library]);
    replies = [says('Кулер заказан.')];
    await ask('Что с кулером?');
    await ask('Когда привезут?');
    const history = JSON.stringify(calls[1]!.body.messages);
    expect(history).toContain('Что с кулером?');
    expect(history).toContain('Кулер заказан.');
    expect(history).toContain('Когда привезут?');
  });

  test('на последнем шаге инструментов нет, и модель отвечает тем, что нашла', async () => {
    const { run, ask } = await open(dirs[library]);
    replies = [find, find, find, find, find, says('Успел посмотреть только открытые.')];
    await ask('Посмотри всё');
    expect(calls).toHaveLength(6);
    expect(calls.map((call) => call.body.tool_choice === 'none')).toEqual([false, false, false, false, false, true]);
    expect(run()).toMatchObject({ end: 'done', text: 'Успел посмотреть только открытые.' });
  });

  test('больше шести раз к модели не обращается, даже если она зовёт инструменты дальше', async () => {
    const { run, ask } = await open(dirs[library]);
    replies = [find];
    await ask('Посмотри всё');
    expect(calls).toHaveLength(6);
    expect(['limit', 'failed']).toContain(run().end);
  });

  test('предел токенов: следующего обращения к модели нет', async () => {
    const { run, ask } = await open(dirs[library]);
    replies = [uses('findRequests', { status: 'open' }, 30_000), says('Лишнее')];
    await ask('Что с кулером?');
    expect(calls).toHaveLength(1);
    expect(run()).toMatchObject({ end: 'limit', tokens: 30_000 });
  });

  test.each(['length', 'content_filter'])('ответ, который модель не закончила, отмечен неполным: %s', async (reason) => {
    const { app, run, ask } = await open(dirs[library]);
    replies = [says('Начало ответа', reason)];
    const id = await ask('Что с кулером?');
    expect(run()).toMatchObject({ end: 'limit', text: 'Начало ответа' });
    await app.call('assistant.again', { id }, maria);
    expect(app.pending()).toEqual([`${library}.answer`]);
  });

  test('«Остановить» посреди ответа закрывает запрос, а пришедший текст остаётся', async () => {
    const { app, run } = await open(dirs[library]);
    replies = [long];
    const id = await app.call('assistant.ask', { question: 'Расскажи всё' }, maria);
    const job = app.next();
    await vi.waitFor(() => expect(run().text).not.toBe(''), { timeout: 5000 });
    await expect(app.call('assistant.ask', { question: 'Ещё вопрос' }, maria)).rejects.toMatchObject({ code: 'busy', status: 409 });
    await app.call('assistant.stop', { id }, maria);
    await job;
    expect(run()).toMatchObject({ end: 'stopped' });
    expect(run().text).toMatch(/^слово0 слово1 /);
    await vi.waitFor(() => expect(calls[0]!.closed).toBe(true));
  });

  test('«Остановить», пока модель дописывает вызов инструмента: он не начинается, и нового обращения нет', async () => {
    const { app, cooler, run } = await open(rare[library]);
    replies = [[...long.slice(0, 20), ...uses('draftMessage', { request: cooler, text: 'Когда?' })], says('Лишнее')];
    const id = await app.call('assistant.ask', { question: 'Что с кулером?' }, maria);
    const job = app.next();
    await vi.waitFor(() => expect(calls[0]?.sent).toBeGreaterThan(5), { timeout: 5000 });
    await app.call('assistant.stop', { id }, maria);
    await job;
    expect(app.rows('drafts')).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(run()).toMatchObject({ end: 'stopped', text: expect.stringMatching(/^слово0 /) });
  });

  test('сбой инструмента: модель видит короткий отказ, причину администратор, а не любой сотрудник', async () => {
    const { app, ask } = await open(dirs[library]);
    const { query } = app.db;
    app.db.query = (table) => {
      if (table === 'requests') throw new TypeError('база не ответила');
      return query(table);
    };
    replies = [find, says('Не получилось.')];
    await ask('Что с кулером?');
    expect(JSON.stringify(calls[1]!.body.messages.at(-1))).not.toContain('база');
    const [admin] = await app.call('assistant.mine', {}, { ...maria, role: 'admin' });
    const [employee] = await app.call('assistant.mine', {}, maria);
    expect(admin.problem).toBe('findRequests: TypeError: база не ответила');
    expect(employee.problem).toBeUndefined();
  });

  test('«Остановить», пока модель молчит: запрос закрывается сразу, а не по сроку тишины', async () => {
    const { app, run } = await open(dirs[library]);
    replies = [SILENCE];
    const id = await app.call('assistant.ask', { question: 'Что с кулером?' }, maria);
    const job = app.next();
    await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: 5000 });
    await app.call('assistant.stop', { id }, maria);
    await job;
    expect(run()).toMatchObject({ end: 'stopped', text: '' });
    await vi.waitFor(() => expect(calls[0]!.closed).toBe(true));
  });

  test.each([
    ['принял запрос и молчит', SILENCE, ''],
    ['замолчал посреди ответа', [chunk({ content: 'Начало ответа' }), SILENCE], 'Начало ответа'],
  ] as const)('сервис %s: ответ неполный, запрос закрыт', async (_name, reply, text) => {
    const { run, ask } = await open(quiet[library]);
    replies = [reply === SILENCE ? reply : [...reply]];
    await ask('Что с кулером?');
    expect(run()).toMatchObject({ end: 'limit', text });
    expect(calls).toHaveLength(1);
    await vi.waitFor(() => expect(calls[0]!.closed).toBe(true));
  });

  test('обрыв: задание упало, пришедший текст остался, повтор начинает заново', async () => {
    const { app, run, ask } = await open(dirs[library]);
    replies = [[...says('Начало ответа и').slice(0, 3), BREAK]];
    const id = await ask('Что с кулером?');
    expect(run()).toMatchObject({ end: 'failed', text: 'Начало ответа и', attempts: 1 });
    expect(app.rows('_scheduled').at(-1)).toMatchObject({ state: 'failed' });

    replies = [says('Кулер заказан.')];
    await app.call('assistant.again', { id }, maria);
    expect(run()).toMatchObject({ text: '' });
    await app.next();
    expect(run()).toMatchObject({ end: 'done', text: 'Кулер заказан.', attempts: 2 });
  });

  test('отказ сервиса: задание упало, а не закончилось пустым ответом', async () => {
    const { app, run, ask } = await open(dirs[library]);
    replies = [401];
    await ask('Что с кулером?');
    expect(run()).toMatchObject({ end: 'failed', text: '' });
    expect(app.rows('_scheduled').at(-1)).toMatchObject({ state: 'failed' });
  });

  test('не уложился в срок: ответ неполный', async () => {
    const dir = await prepare(library, `assistant-${library}-short`, (copied) => patch(copied, LOOP, 'MAX_MS = 280_000', 'MAX_MS = 500'));
    const { run, ask } = await open(dir);
    replies = [long];
    await ask('Расскажи всё');
    expect(run()).toMatchObject({ end: 'limit' });
    expect(run().text).toMatch(/^слово0 /);
    expect(calls[0]!.sent).toBeLessThan(long.length);
  });
});

describe('вопрос и повтор', () => {
  test('пока ответ готовится, новый не начнётся', async () => {
    const { app } = await open(dirs.vercel);
    await app.call('assistant.ask', { question: 'Первый' }, maria);
    await expect(app.call('assistant.ask', { question: 'Второй' }, maria)).rejects.toMatchObject({ code: 'busy', status: 409 });
    await app.call('assistant.ask', { question: 'Свой вопрос' }, timur); // у каждого своя очередь
    expect(app.pending()).toEqual(['vercel.answer', 'vercel.answer']);
  });

  test('в день 20 попыток вместе с повторами, назавтра снова', async () => {
    const { app } = await open(dirs.vercel);
    const day = new Date().toISOString().slice(0, 10);
    const old = await app.db.insert('runs', { owner: maria.id, day: '2026-12-21', question: 'Вчера', text: '', tokens: 0, attempts: 1, end: 'failed' });
    const id = await app.db.insert('runs', { owner: maria.id, day, question: 'Сегодня', text: '', tokens: 0, attempts: 19, end: 'failed' });
    await app.call('assistant.again', { id }, maria);
    expect(app.rows('runs').find((run) => run._id === id)).toMatchObject({ attempts: 20 });
    await app.refuse();
    for (const again of [id, old]) await expect(app.call('assistant.again', { id: again }, maria)).rejects.toMatchObject({ code: 'day_limit', status: 429 });
    await expect(app.call('assistant.ask', { question: 'Ещё' }, maria)).rejects.toMatchObject({ code: 'day_limit', status: 429 });

    vi.setSystemTime(Date.now() + DAY);
    await app.call('assistant.again', { id: old }, maria);
    expect(app.rows('runs').find((run) => run._id === old)).toMatchObject({ day: '2026-12-23', attempts: 1 });
  });

  test('остановленное до начала к модели не обращается', async () => {
    const { app } = await open(dirs.vercel);
    const id = await app.call('assistant.ask', { question: 'Что с кулером?' }, maria);
    await app.call('assistant.stop', { id }, maria);
    expect(await app.next()).toBe(false);
    expect(await app.call('assistant.mine', {}, maria)).toMatchObject([{ state: 'canceled', stop: true }]);
    expect(calls).toEqual([]);
    await app.call('assistant.again', { id }, maria);
    expect(app.pending()).toEqual(['vercel.answer']);
  });

  test('чужие вопросы и черновики не видны и не меняются', async () => {
    const { app, cooler } = await open(dirs.vercel);
    const id = await app.db.insert('runs', { owner: maria.id, day: '2026-12-22', question: 'Мой', text: '', tokens: 0, attempts: 1, end: 'failed' });
    const draft = await app.db.insert('drafts', { run: id, request: cooler, text: 'Когда?', assignee: 31, assigneeName: 'Лев Ковалёв', state: 'waiting' });
    expect(await app.call('assistant.mine', {}, timur)).toEqual([]);
    for (const [fn, args] of [
      ['assistant.stop', { id }],
      ['assistant.again', { id }],
      ['assistant.decide', { id: draft, text: 'Когда?', assignee: 31, approved: true }],
    ] as const) {
      await expect(app.call(fn, args, timur)).rejects.toMatchObject({ code: 'not_found', status: 404 });
    }
    expect(app.pending()).toEqual([]);
  });

  test('повтор убирает черновики без решения, а решённые остаются и второй раз не появляются', async () => {
    const { app, cooler } = await open(dirs.vercel);
    const monitor = await app.db.insert('requests', { owner: maria.id, title: 'Монитор', status: 'open', assignee: 33, assigneeName: 'Анна Смирнова' });
    const id = await app.db.insert('runs', { owner: maria.id, day: '2026-12-22', question: 'Напиши всем', text: 'Начало', tokens: 0, attempts: 1, end: 'failed' });
    await app.db.insert('drafts', { run: id, request: cooler, text: 'Когда кулер?', assignee: 31, assigneeName: 'Лев Ковалёв', state: 'sent' });
    await app.db.insert('drafts', { run: id, request: monitor, text: 'Когда монитор?', assignee: 33, assigneeName: 'Анна Смирнова', state: 'waiting' });
    await app.call('assistant.again', { id }, maria);
    expect(app.rows('drafts').map((draft) => draft.state)).toEqual(['sent']);
    await expect(app.call('assistant.addDraft', { run: id, request: cooler, text: 'Ещё раз' }, maria)).rejects.toMatchObject({ code: 'decided' });
    await app.call('assistant.addDraft', { run: id, request: monitor, text: 'Когда монитор?' }, maria);
    await app.call('assistant.addDraft', { run: id, request: monitor, text: 'Монитор уже едет?' }, maria);
    expect(app.rows('drafts').map((draft) => draft.text)).toEqual(['Когда кулер?', 'Монитор уже едет?']);
  });
});

describe('решение сотрудника', () => {
  type Reply = NonNullable<Outside['pachca']>;
  const TEXT = 'Когда привезут кулер?';

  async function drafted(reply: Reply = () => ({ status: 201, data: { data: { id: 77 } } })) {
    const pachca = vi.fn<Reply>(reply);
    const { app, cooler } = await open(dirs.vercel, { pachca });
    const to = { assignee: 31, assigneeName: 'Лев Ковалёв' };
    const run = await app.db.insert('runs', { owner: maria.id, day: '2026-12-22', question: 'Спроси', text: '', tokens: 0, attempts: 1, end: 'done' });
    const id = await app.db.insert('drafts', { run, request: cooler, text: TEXT, state: 'waiting', ...to });
    /** Решение о том черновике, который сотрудник видел: с этим получателем. */
    const decide = (approved: boolean, assignee = to.assignee) => app.call('assistant.decide', { id, text: TEXT, assignee, approved }, maria);
    /** Черновик, каким его показывает экран. */
    const shown = async () => (await app.call('assistant.mine', {}, maria))[0].drafts[0];
    /** В заявке сменили исполнителя. */
    const reassign = () => app.db.patch('requests', cooler, { assignee: 99, assigneeName: 'Анна Смирнова' });
    return { app, id, pachca, decide, shown, reassign, draft: () => app.rows('drafts')[0]! };
  }

  test('сообщение уходит исполнителю из заявки один раз', async () => {
    const { app, id, pachca, decide, draft } = await drafted();
    await decide(true);
    expect(pachca).not.toHaveBeenCalled();
    await app.next();
    expect(draft()).toMatchObject({ state: 'sent', message: 77 });
    expect(pachca.mock.calls.map(([call]) => call.body.message)).toEqual([{ entity_type: 'user', entity_id: 31, content: TEXT }]);

    await expect(decide(true)).rejects.toMatchObject({ code: 'changed', status: 409 });
    await app.call('assistant.send', { id }, maria);
    expect(pachca).toHaveBeenCalledTimes(1);
  });

  test('решение относится к тексту, который сотрудник видел', async () => {
    const { app, id, decide, draft } = await drafted();
    await app.db.patch('drafts', id, { text: 'Где кулер?!' });
    await expect(decide(true)).rejects.toMatchObject({ code: 'changed', status: 409 });
    expect(draft().state).toBe('waiting');
    expect(app.pending()).toEqual([]);
  });

  test('исполнитель сменился до решения: сотрудник видит нового и решает о нём', async () => {
    const { app, pachca, decide, shown, reassign } = await drafted();
    expect(await shown()).toMatchObject({ assigneeName: 'Лев Ковалёв', moved: false });
    await reassign();
    expect(await shown()).toMatchObject({ assignee: 99, assigneeName: 'Анна Смирнова', moved: true });
    await expect(decide(true)).rejects.toMatchObject({ code: 'changed', status: 409 });
    expect(app.pending()).toEqual([]);

    await decide(true, 99);
    await app.next();
    expect(pachca.mock.calls.map(([call]) => call.body.message.entity_id)).toEqual([99]);
    await app.db.patch('requests', (await shown()).request, { assignee: 31, assigneeName: 'Лев Ковалёв' });
    expect(await shown()).toMatchObject({ state: 'sent', assigneeName: 'Анна Смирнова', moved: false }); // кому ушло, уже не меняется
  });

  test('исполнитель сменился после решения: сообщение не уходит, нужно решить заново', async () => {
    const { app, pachca, decide, shown, reassign } = await drafted();
    await decide(true);
    await reassign();
    await app.next();
    expect(pachca).not.toHaveBeenCalled();
    expect(await shown()).toMatchObject({ state: 'waiting', assignee: 99, moved: true });

    await decide(true, 99);
    await app.next();
    expect(pachca.mock.calls.map(([call]) => call.body.message.entity_id)).toEqual([99]);
    expect(await shown()).toMatchObject({ state: 'sent', moved: false });
  });

  test('отклонённое не отправляется', async () => {
    const { app, id, pachca, decide, draft } = await drafted();
    await decide(false);
    expect(app.pending()).toEqual([]);
    await app.call('assistant.send', { id }, maria);
    expect(pachca).not.toHaveBeenCalled();
    expect(draft().state).toBe('declined');
  });

  test('отправка не началась: сообщение не ушло, и его можно отправить ещё раз', async () => {
    const { app, pachca, decide, draft, shown } = await drafted();
    await decide(true);
    expect(await shown()).toMatchObject({ state: 'approved' });
    await expect(decide(true)).rejects.toMatchObject({ code: 'changed', status: 409 }); // задание ещё ждёт
    await app.refuse();
    expect(await shown()).toMatchObject({ state: 'failed' });

    await decide(true);
    expect(await shown()).toMatchObject({ state: 'approved' });
    await app.next();
    expect(draft()).toMatchObject({ state: 'sent', message: 77 });
    expect(pachca).toHaveBeenCalledTimes(1);
  });

  test('отправка прервалась после отметки: исход неизвестен, и второй раз сообщение не уходит', async () => {
    const { app, id, pachca, decide, shown } = await drafted();
    await decide(true);
    await app.db.patch('drafts', id, { state: 'sending' });
    expect(await shown()).toMatchObject({ state: 'sending' });
    await app.refuse();
    expect(await shown()).toMatchObject({ state: 'unknown' });
    await expect(decide(true)).rejects.toMatchObject({ code: 'changed', status: 409 });
    expect(app.pending()).toEqual([]);
    expect(pachca).not.toHaveBeenCalled();
  });

  test('после обрыва исход неизвестен, и второй раз сообщение не уходит', async () => {
    const { app, id, pachca, decide, draft } = await drafted(() => {
      throw new Error('connection lost');
    });
    await decide(true);
    await app.next();
    expect(draft().state).toBe('unknown');
    await expect(decide(true)).rejects.toMatchObject({ code: 'changed' });
    await app.call('assistant.send', { id }, maria);
    expect(pachca).toHaveBeenCalledTimes(1);
  });

  test('Пачка отказала: сотрудник может отправить ещё раз', async () => {
    const { app, pachca, decide, draft } = await drafted();
    pachca.mockResolvedValueOnce({ status: 403, data: { errors: [{ code: 'forbidden' }] } });
    await decide(true);
    await app.next();
    expect(draft().state).toBe('failed');
    await decide(true);
    await app.next();
    expect(draft()).toMatchObject({ state: 'sent', message: 77 });
    expect(pachca).toHaveBeenCalledTimes(2);
  });
});
