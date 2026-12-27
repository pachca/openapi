import { build } from '@pachca/app-sdk/build';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { copy } from './apps.js';
import { memory } from './memory.js';

// Код страницы «Задания и расписание»: сколько писем впереди, видно по фазе запуска.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 9, 10) });
});

afterEach(() => {
  vi.useRealTimers();
});

test('очередь: работающее письмо и те, что ждут места, считаются отдельно', async () => {
  const dir = copy('docs-jobs', 'jobs-queue');
  await build(dir, { skipCheck: true, log: () => {} });
  const seen: unknown[] = [];
  const app = await memory(dir, {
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
