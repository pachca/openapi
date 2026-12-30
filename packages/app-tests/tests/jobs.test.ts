import { build } from '@pachca/app-sdk/build';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { copy } from './apps.js';
import { memory } from './memory.js';

// Код страниц «Задания и расписание», «Долгие запросы и модели» и «API Пачки»: очередь, личные расписания, отложенные запросы и файлы.
const jobs = copy('docs-jobs', 'jobs-queue');
beforeAll(async () => {
  await build(jobs, { skipCheck: true, log: () => {} });
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 9, 10) });
});

afterEach(() => {
  vi.useRealTimers();
});

test('очередь: работающее письмо и те, что ждут места, считаются отдельно', async () => {
  const seen: unknown[] = [];
  const app = await memory(jobs, {
    fetch: async () => {
      seen.push(await app.call('queue.load', {}, { id: '12' }));
      return Response.json({ id: 'письмо-1' });
    },
  });
  await app.call('mail.send', { to: 'office@example.com', text: 'Счёт' }, { id: '7' });
  await app.call('mail.send', { to: 'office@example.com', text: 'Акт' }, { id: '7' });
  expect(await app.call('queue.load', {}, { id: '12' })).toEqual({ working: 0, queued: 2, later: 0 });
  await app.next();
  await app.next();
  expect(seen).toEqual([{ working: 1, queued: 1, later: 0 }, { working: 1, queued: 0, later: 0 }]);
  expect(await app.call('queue.load', {}, { id: '12' })).toEqual({ working: 0, queued: 0, later: 0 });
});

test('личные напоминания: чужое и расписание бота по id не тронуть', async () => {
  const app = await memory(jobs);
  const id = await app.call('mySchedules.create', { text: 'Полить цветы', hours: 4 }, { id: '7' });
  await app.call('reminders.add', { text: 'Созвон', at: Date.now() + 60_000 }, { id: '7' });
  const bot = app.rows('reminders')[0]!.schedule;
  for (const [target, who] of [[id, '12'], [bot, '12'], [bot, '7']]) {
    await expect(app.call('mySchedules.cancel', { id: target }, { id: who })).rejects.toMatchObject({ code: 'not_found' });
  }
  await app.call('mySchedules.change', { id, text: 'Полить фикус', hours: 1 }, { id: '7' });
  await app.call('mySchedules.pause', { id }, { id: '7' });
  expect(await app.call('mySchedules.list', {}, { id: '7' })).toMatchObject([{ id, text: 'Полить фикус', hours: 1, state: 'paused' }]);
  await app.call('mySchedules.resume', { id }, { id: '7' });
  await app.call('mySchedules.cancel', { id }, { id: '7' });
  expect(await app.call('mySchedules.list', {}, { id: '7' })).toEqual([]);
});

test('помощник: модель просит дежурного, получает его и отвечает на сообщение', async () => {
  const dir = copy('docs-agents', 'jobs-agent');
  await build(dir, { skipCheck: true, log: () => {} });
  const asked: string[] = [];
  const sent: any[] = [];
  const app = await memory(dir, {
    fetch: async (_url, request) => {
      asked.push(JSON.stringify(request));
      const content = asked.length === 1 ? '{"tool":"on_duty","day":"2026-12-25"}' : '{"answer":"В пятницу дежурит Мария"}';
      return Response.json({ choices: [{ message: { content } }] });
    },
    pachca: (call) => (sent.push(call.body), { status: 201, data: { data: { id: 1 } } }),
  });
  await app.db.insert('duties', { day: '2026-12-25', name: 'Мария' });
  await app.call('agent.run', { question: 'Кто дежурит в пятницу?', chatId: 5, messageId: 9 }, { id: '7' });
  expect(await app.call('agent.queue', {}, { id: '7' })).toEqual({ working: 0, waiting: 1 });
  await app.pass(1000);
  expect(asked).toHaveLength(2);
  expect(sent).toMatchObject([{ message: { entity_id: 5, parent_message_id: 9, content: 'В пятницу дежурит Мария' } }]);
});

test('вложения сообщения сохраняются по одному', async () => {
  const dir = copy('docs-pachca-api', 'jobs-files');
  await build(dir, { skipCheck: true, log: () => {} });
  const app = await memory(dir, {
    pachca: () => ({ status: 200, data: { data: { id: 3, files: [{ id: 10 }, { id: 11 }] } } }),
    file: ({ id }) => ({ id: `uuid-${id}`, name: `${id}.pdf`, size: 1, contentType: 'application/pdf' }),
  });
  await app.call('files.keep', { messageId: 3 }, { id: '7' });
  await app.pass(1000);
  expect(app.rows('files')).toMatchObject([{ file: 'uuid-10', owner: '7' }, { file: 'uuid-11', owner: '7' }]);
  expect(app.rows('_scheduled')[0]).toMatchObject({ state: 'success', result: '2' });
});

test('утренняя сводка: отказ 429 посреди порции не теряет и не повторяет получателей', async () => {
  const dir = copy('docs-requests', 'jobs-digest');
  await build(dir, { skipCheck: true, log: () => {} });
  const sent: number[] = [];
  let calls = 0;
  const app = await memory(dir, {
    pachca: ({ body }) => {
      if (++calls === 3) return { status: 429 };
      sent.push(body.message.entity_id);
      return { status: 201, data: { data: { id: 1 } } };
    },
  });
  const users = Array.from({ length: 12 }, (_, i) => 100 + i);
  for (const user of users) await app.db.insert('approvals', { userId: String(user), state: 'waiting' });
  await app.call('digest.post', {}, { id: '1' });
  await app.pass(2 * 60_000);
  expect(sent).toEqual(users);
});

test('остатки: отказ по артикулу сохраняет остальные ответы, повторы пропускаются', async () => {
  const seen: string[] = [];
  const app = await memory(jobs, {
    fetch: async (url) => {
      const sku = url.split('/').pop()!;
      seen.push(sku);
      if (sku === 'B') return new Response(null, { status: 404 });
      if (sku === 'C') return new Response('сломанный JSON');
      if (sku === 'D') return Response.json(-1);
      return Response.json(sku === 'A' ? 0 : 7);
    },
  });
  await app.call('stock.checkStock', { skus: ['A', 'B', 'C', 'D', 'A', 'E'] }, { id: '7' });
  await app.pass(1000);
  expect(seen).toEqual(['A', 'B', 'C', 'D', 'E']);
  const run = app.rows('_scheduled')[0]!;
  expect(run.state).toBe('success');
  expect(JSON.parse(run.result)).toEqual({
    items: [{ sku: 'A', count: 0 }, { sku: 'E', count: 7 }],
    failures: [{ sku: 'B', code: 'http_404' }, { sku: 'C', code: 'invalid_count' }, { sku: 'D', code: 'invalid_count' }],
  });
});

test('остатки: неверный артикул останавливает всю проверку до первого запроса', async () => {
  const fetch = vi.fn(async () => Response.json(1));
  const app = await memory(jobs, { fetch });
  await app.call('stock.checkStock', { skus: ['A', ''] }, { id: '7' });
  await app.pass(1000);
  expect(fetch).not.toHaveBeenCalled();
  expect(app.rows('_scheduled')[0]).toMatchObject({ state: 'failed', errorCode: 'bad_skus' });
});
