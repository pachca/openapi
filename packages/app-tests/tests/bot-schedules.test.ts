import { build } from '@pachca/app-sdk/build';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { copy } from './apps.js';
import { memory, type Outside } from './memory.js';
import { reportsContract } from './reports.js';

// Расписание бота сотрудник не отменяет: задание само сверяется с записью. Здесь поведение, типы и сборку проверяет docs.test.ts.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const maria = { id: '7' };
const admin = { id: '1', role: 'admin' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 9, 10) });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Собранный пример и тексты сообщений, которые бот отправил, со временем отправки. */
async function start(name: string, outside: Outside = {}, options: Parameters<typeof build>[1] = {}) {
  const dir = copy(name, `bot-${name}`);
  await build(dir, { ...options, skipCheck: true, log: () => {} });
  const sent: { at: string; text: string; message: any }[] = [];
  const app = await memory(dir, {
    pachca: ({ path, body }) => {
      if (body?.message) sent.push({ at: new Date().toISOString().slice(5, 16), text: body.message.content, message: body.message });
      return path.startsWith('/users/') ? { status: 200, data: { data: { id: 7, role: 'user', suspended: false } } } : { status: 201, data: { data: { id: 1 } } };
    },
    ...outside,
  });
  return { app, sent, times: () => sent.map((m) => m.at) };
}

test('встречу перенесли и вернули обратно: напоминание одно, по последнему времени', async () => {
  const { app, sent, times } = await start('docs-rooms');
  const office = await app.db.insert('offices', { name: 'Москва', offset: 180 });
  const room = await app.db.insert('rooms', { office, name: 'Байкал', seats: 4, screen: true, video: true });
  const draft = { room, date: '2026-12-22', start: '15:00', end: '16:00', title: 'План', guests: [] };
  const id = await app.call('bookings.add', draft, maria);
  await app.call('bookings.update', { id, ...draft, start: '17:00', end: '18:00' }, maria);
  await app.call('bookings.update', { id, ...draft }, maria);
  const other = await app.call('bookings.add', { ...draft, start: '19:00', end: '20:00' }, maria);
  await app.call('offices.updateOffice', { id: office, name: 'Самара', offset: 240 }, { ...maria, audiences: ['officeAdmins'] });
  await app.pass(3 * HOUR);
  expect(times()).toEqual(['12-22T10:50']); // 15:00 в Самаре это 11:00 UTC
  expect(sent[0]!.text).toContain('15:00–16:00');
  await app.call('bookings.cancel', { id: other }, maria);
  await app.pass(DAY);
  expect(sent).toHaveLength(1);
});

test('срок опроса сдвинули: напоминание и завершение только по новому', async () => {
  const { app, sent } = await start('docs-poll');
  const id = await app.db.insert('polls', { question: 'Куда едем?', author: '7', everyone: false, voters: 0, reminders: 0 });
  await app.db.insert('invites', { poll: id, userId: '12' });
  const closesAt = Date.now() + 2 * DAY;
  for (const days of [0, 2]) await app.call('manage.reschedule', { id, closesAt: closesAt + days * DAY, autoRemind: true }, maria);
  await app.pass(5 * DAY);
  expect(sent.map((m) => `${m.at} ${m.text.split(':')[0]}`)).toEqual(['12-25T09:10 Ждём ваш голос', '12-26T09:10 Опрос завершён']);
});

test('день выхода новичка перенесли: бот здоровается один раз', async () => {
  const { app, times } = await start('docs-onboarding');
  const hr = { ...maria, audiences: ['hr'] };
  const template = await app.db.insert('templates', { title: 'Общий' });
  await app.db.insert('steps', { template, stage: 'day', order: 1, title: 'Познакомиться', minutes: 10, text: '' });
  const id = await app.call('newcomers.add', { userId: '20', mentor: '21', startsOn: '2026-12-24', template }, hr);
  await app.call('newcomers.update', { id, mentor: '21', startsOn: '2026-12-28' }, hr);
  await app.pass(10 * DAY);
  expect(times()).toEqual(['12-28T07:00', '12-28T07:00']); // новичку и наставнику
});

test('сводка: час и выключатель лежат в таблице, расписание из кода с ними сверяется', async () => {
  const { app, times } = await start('docs-jobs');
  /** Срок расписания из кода: задание запускается без сотрудника раз в 15 минут, здесь в нужный момент. */
  const tick = async (hours: number) => {
    vi.setSystemTime(Date.UTC(2026, 11, 22, hours));
    await app.call('digest.post', {}, admin);
    await app.pass(0);
  };
  const enable = (hour: number) => app.call('digest.enable', { chatId: 5, hour }, admin);
  await enable(13);
  await enable(14); // 11:00 UTC
  for (const hour of [10, 11, 11.25, 12]) await tick(hour);
  expect(times()).toEqual(['12-22T11:00']);
  expect(await app.call('digest.next', {}, maria)).toEqual({ chatId: 5, nextAt: Date.UTC(2026, 11, 23, 11) });
  await app.call('digest.disable', {}, admin);
  await tick(35);
  expect(times()).toHaveLength(1);
});

test('отпуск согласовали на ходу: сотруднику приходит кнопка, и статус ставится от его имени', async () => {
  const { app, sent } = await start('docs-vacations');
  await app.db.insert('settings', { approver: '1' });
  const id = await app.call('vacations.add', { from: '2026-12-21', to: '2026-12-25' }, maria);
  await app.pass(MINUTE);
  await app.call('approval.decide', { id, approve: true }, admin);
  await app.pass(MINUTE);
  expect(sent.at(-1)!.message.widget).toMatchObject({ name: 'card.vacation', args: { id } });
  const canSetStatus = async (person: { id: string }) => (await app.call('vacations.get', { id }, person)).canSetStatus;
  expect([await canSetStatus(maria), await canSetStatus(admin)]).toEqual([true, false]);
  await app.call('statuses.now', { id }, maria);
  expect(app.rows('_scheduled').at(-1)).toMatchObject({ fn: 'statuses.put', as: 'user', initiatorId: '7', state: 'pending' });
});

test('заказ идёт от имени сотрудника: номер из заявки покажет useJobStatus', async () => {
  const { app } = await start('docs-interface', { fetch: async () => Response.json({}) });
  const id = await app.call('requests.add', { title: 'Кресло' }, maria);
  await app.call('requests.order', { id }, maria);
  await app.pass(0);
  const { order } = await app.call('requests.get', { id }, maria);
  expect(app.rows('_scheduled')).toMatchObject([{ _id: order, as: 'user', initiatorId: '7', state: 'success' }]);
});

test('доска: на все действия за полминуты одно обновление миниатюры', async () => {
  const { app } = await start('docs-whiteboard');
  const board = await app.call('boards.create', { title: 'Ретро' }, maria);
  const add = (n: number) => app.call('items.apply', { board, changes: [{ type: 'add', item: { id: `sticker${n}`, type: 'note', x: n, y: 0, text: 'Стикер' } }] }, maria);
  const snapshots = () => app.rows('_scheduled').filter((run) => run.fn === 'boards.snapshot').length;
  for (let n = 0; n < 5; n++) await add(n);
  expect(snapshots()).toBe(1);
  await app.pass(MINUTE);
  await add(5);
  expect(snapshots()).toBe(2);
});

test('голоса подряд: правка с меньшим числом дошла последней, и обработчик её исправляет', async () => {
  let button = '';
  let vote: ((id: string) => Promise<unknown>) | undefined;
  const { app } = await start('docs-bot', {
    pachca: async ({ body }) => {
      const second = vote;
      vote = undefined;
      await second?.('12'); // пока шла первая правка, проголосовал коллега
      button = body.message.buttons[0][0].text;
      return { status: 200, data: { data: { id: 1 } } };
    },
  });
  await app.db.insert('ideas', { text: 'Кофе', area: 'Офис', author: '1', status: 'new', messageId: 5 });
  const click = (id: string) => app.call('clicks.support', { message_id: 5 }, { id });
  vote = click;
  await click('7');
  expect(button).toBe('Поддержать: 2');
});

test('загрузку за тот же день можно повторить после отказа', async () => {
  const { app } = await start('docs-app-calls', {}, { loadContract: () => reportsContract('bot-reports-contract') });
  for (let n = 0; n < 2; n++) await app.call('loads.start', { day: '2026-12-21' }, maria);
  expect(app.rows('_scheduled')).toHaveLength(2);
});
