import { build } from '@pachca/app-sdk/build';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { copy, json } from './apps.js';
import { memory } from './memory.js';

// Код страницы «Кэш, блокировки и рассылка». Типы и сборку проверяет docs.test.ts, здесь поведение: сроки, повторы, порции, решение.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const maria = { id: '7' };
const timur = { id: '12' };
const admin = { id: '1', role: 'admin' };
const guest = { id: '90', role: 'guest' };

let dir: string;

beforeAll(async () => {
  dir = copy('docs-recipes', 'recipes');
  await build(dir, { skipCheck: true, log: () => {} });
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 22, 9, 10) });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('кэш со сроком', () => {
  const service = () => vi.fn(async (_url: string) => Response.json({ rate: 90.5 }));

  test('пока значение свежее, сервис не спрашивают', async () => {
    const fetch = service();
    const app = await memory(dir, { fetch });
    expect(await app.call('rates.current', { currency: 'USD' }, maria)).toBeNull();
    expect(await app.call('rates.refresh', { currency: 'USD' }, maria)).toBe(90.5);
    expect(await app.call('rates.refresh', { currency: 'USD' }, timur)).toBe(90.5);
    expect(await app.call('rates.current', { currency: 'USD' }, timur)).toBe(90.5);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://api.example.com/rates/USD']);
  });

  test('просроченное скрыто до очистки, хотя строка ещё в таблице', async () => {
    const fetch = service();
    const app = await memory(dir, { fetch });
    await app.call('rates.refresh', { currency: 'USD' }, maria);
    vi.setSystemTime(Date.now() + HOUR);
    expect(app.rows('temp').map((row) => row.key)).toContain('rate:USD');
    expect(await app.call('rates.current', { currency: 'USD' }, maria)).toBeNull();
    await app.call('rates.refresh', { currency: 'USD' }, maria);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(app.rows('temp').filter((row) => row.key === 'rate:USD')).toHaveLength(1);
  });

  test('отказ сервиса не сохраняется', async () => {
    const app = await memory(dir, { fetch: async () => new Response('', { status: 503 }) });
    await expect(app.call('rates.refresh', { currency: 'USD' }, maria)).rejects.toMatchObject({ code: 'rates_down' });
    expect(await app.call('rates.current', { currency: 'USD' }, maria)).toBeNull();
  });

  test('счётчик: 60 запросов к сервису в час, со следующего часа снова', async () => {
    const fetch = service();
    const app = await memory(dir, { fetch });
    const code = (n: number) => `A${String.fromCharCode(65 + Math.floor(n / 26), 65 + (n % 26))}`;
    for (let n = 0; n < 60; n++) await app.call('rates.refresh', { currency: code(n) }, maria);
    await expect(app.call('rates.refresh', { currency: 'USD' }, maria)).rejects.toMatchObject({ code: 'rates_limit', status: 429 });
    expect(fetch).toHaveBeenCalledTimes(60);
    vi.setSystemTime(Date.UTC(2026, 11, 22, 10));
    expect(await app.call('rates.refresh', { currency: 'USD' }, maria)).toBe(90.5);
  });

  test('гостю отказ до запроса к сервису', async () => {
    const fetch = service();
    const app = await memory(dir, { fetch });
    for (const fn of ['rates.current', 'rates.refresh']) {
      await expect(app.call(fn, { currency: 'USD' }, guest)).rejects.toMatchObject({ code: 'guests_denied', status: 403 });
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(app.rows('temp')).toEqual([]);
  });
});

describe('повтор без дубля', () => {
  test('такое же обращение за 10 минут отдаёт номер первого, у каждого сотрудника своё', async () => {
    const app = await memory(dir);
    const first = await app.call('tickets.create', { subject: 'Не печатает принтер' }, maria);
    expect(await app.call('tickets.create', { subject: ' Не печатает принтер ' }, maria)).toBe(first);
    expect(await app.call('tickets.create', { subject: 'Не печатает принтер' }, timur)).not.toBe(first);
    expect(app.rows('tickets')).toHaveLength(2);
    vi.setSystemTime(Date.now() + 10 * MINUTE);
    expect(await app.call('tickets.create', { subject: 'Не печатает принтер' }, maria)).not.toBe(first);
  });

  test('отказ не оставляет ни записи, ни отметки', async () => {
    const app = await memory(dir);
    await expect(app.call('tickets.create', { subject: ' ' }, maria)).rejects.toMatchObject({ code: 'bad_subject' });
    expect([app.rows('tickets'), app.rows('temp'), app.pending()]).toEqual([[], [], []]);
  });
});

describe('очистка по сроку', () => {
  const sweeps = (app: Awaited<ReturnType<typeof memory>>) => app.pending().filter((fn) => fn === 'cleanup.sweep').length;

  test('удаляет только просроченное, порциями, и останавливается на пустой таблице', async () => {
    const app = await memory(dir);
    for (let n = 0; n < 450; n++) await app.db.insert('temp', { key: `old:${n}`, value: '1', expiresAt: Date.now() + MINUTE });
    await app.db.insert('temp', { key: 'long', value: '1', expiresAt: Date.now() + 90 * MINUTE });
    await app.call('tickets.create', { subject: 'Нет света' }, maria);
    expect(sweeps(app)).toBe(1);

    vi.setSystemTime(Date.now() + HOUR);
    await app.next();
    expect(app.rows('temp')).toHaveLength(252); // первая порция из 200
    await app.pass(0);
    expect(app.rows('temp').map((row) => row.key)).toEqual(['long']);
    expect(sweeps(app)).toBe(1);

    await app.pass(HOUR);
    expect(app.rows('temp')).toEqual([]);
    expect(sweeps(app)).toBe(0);
  });

  test('цепочка одна, а остановившуюся поднимает следующая запись', async () => {
    const app = await memory(dir);
    await app.call('tickets.create', { subject: 'Нет света' }, maria);
    await app.call('tickets.create', { subject: 'Сломан стул' }, timur);
    expect(sweeps(app)).toBe(1);
    await app.refuse();
    expect(sweeps(app)).toBe(0);
    await app.call('tickets.create', { subject: 'Нужен монитор' }, timur);
    expect(sweeps(app)).toBe(1);
    expect(app.rows('sweeps')).toHaveLength(1);
  });
});

test('запись по прежнему значению: вторая правка той же версии получает отказ', async () => {
  const app = await memory(dir);
  const id = await app.db.insert('pages', { text: 'Как оформить отпуск', editor: '7', revision: 1 });
  const { revision } = await app.call('pages.get', { id }, timur);
  await app.call('pages.save', { id, revision, text: 'Правка Марии' }, maria);
  await expect(app.call('pages.save', { id, revision, text: 'Правка Тимура' }, timur)).rejects.toMatchObject({ code: 'changed', status: 409 });
  expect(app.rows('pages')[0]).toMatchObject({ text: 'Правка Марии', editor: '7', revision: 2 });
});

describe('блокировка со сроком', () => {
  async function opened() {
    const app = await memory(dir);
    return { app, id: await app.db.insert('tickets', { subject: 'Не печатает принтер' }) };
  }

  test('пока обращение занято, другой его не возьмёт', async () => {
    const { app, id } = await opened();
    await app.call('tickets.take', { id }, maria);
    expect(await app.call('tickets.holder', { id }, timur)).toMatchObject({ owner: '7', until: Date.now() + 5 * MINUTE });
    await expect(app.call('tickets.take', { id }, timur)).rejects.toMatchObject({ code: 'busy', status: 409 });
  });

  test('продление сдвигает срок', async () => {
    const { app, id } = await opened();
    const turn = await app.call('tickets.take', { id }, maria);
    vi.setSystemTime(Date.now() + 4 * MINUTE);
    await app.call('tickets.keep', { id, turn }, maria);
    vi.setSystemTime(Date.now() + 4 * MINUTE);
    await expect(app.call('tickets.take', { id }, timur)).rejects.toMatchObject({ code: 'busy' });
  });

  test('срок вышел: берёт другой, а опоздавший прежний владелец ничего не запишет', async () => {
    const { app, id } = await opened();
    const old = await app.call('tickets.take', { id }, maria);
    vi.setSystemTime(Date.now() + 5 * MINUTE);
    expect(await app.call('tickets.holder', { id }, timur)).toBeNull();
    const turn = await app.call('tickets.take', { id }, timur);
    await expect(app.call('tickets.answer', { id, turn: old, text: 'Поздно' }, maria)).rejects.toMatchObject({ code: 'lost', status: 409 });
    await expect(app.call('tickets.answer', { id, turn, text: 'Чужой номер' }, maria)).rejects.toMatchObject({ code: 'lost' });
    await expect(app.call('tickets.keep', { id, turn: old }, maria)).rejects.toMatchObject({ code: 'lost' });
    await app.call('tickets.answer', { id, turn, text: 'Заменили картридж' }, timur);
    expect(app.rows('tickets')[0]).toMatchObject({ answer: 'Заменили картридж', answeredBy: '12' });
  });

  test('после срока владелец не пишет, даже если обращение никто не взял', async () => {
    const { app, id } = await opened();
    const turn = await app.call('tickets.take', { id }, maria);
    vi.setSystemTime(Date.now() + 5 * MINUTE);
    await expect(app.call('tickets.answer', { id, turn, text: 'Поздно' }, maria)).rejects.toMatchObject({ code: 'lost' });
    expect(app.rows('tickets')[0]).not.toHaveProperty('answer');
  });

  test('на отвеченное обращение второй раз не отвечают, номер первой вкладки не действует', async () => {
    const { app, id } = await opened();
    const first = await app.call('tickets.take', { id }, maria);
    const second = await app.call('tickets.take', { id }, maria); // вторая вкладка
    await expect(app.call('tickets.answer', { id, turn: first, text: 'Из первой вкладки' }, maria)).rejects.toMatchObject({ code: 'lost' });
    await expect(app.call('tickets.answer', { id, turn: second, text: ' ' }, maria)).rejects.toMatchObject({ code: 'bad_answer' });
    await app.call('tickets.answer', { id, turn: second, text: 'Из второй вкладки' }, maria);
    expect(await app.call('tickets.holder', { id }, timur)).toBeNull();
    await expect(app.call('tickets.take', { id }, timur)).rejects.toMatchObject({ code: 'answered', status: 409 });
    expect(app.rows('tickets')[0]).toMatchObject({ answer: 'Из второй вкладки', answeredBy: '7' });
  });

  test('отпущенное без ответа берёт другой, и номера владения не начинаются заново', async () => {
    const { app, id } = await opened();
    const old = await app.call('tickets.take', { id }, maria);
    await app.call('tickets.leave', { id, turn: old }, maria);
    const turn = await app.call('tickets.take', { id }, timur);
    expect(turn).toBeGreaterThan(old);
    await app.call('tickets.leave', { id, turn: old }, maria); // опоздавшее «Отмена» чужое владение не снимает
    expect(await app.call('tickets.holder', { id }, maria)).toMatchObject({ owner: '12' });
  });
});

describe('длинная работа порциями', () => {
  async function filled(count: number) {
    const app = await memory(dir);
    for (let n = 0; n < count; n++) await app.db.insert('orders', { title: `Заявка ${n}`, amount: n });
    return app;
  }

  test('каждая порция записывает свои заявки и сколько готово', async () => {
    const app = await filled(250);
    await app.call('recounts.start', { rate: 90 }, admin);
    await app.next();
    expect(await app.call('recounts.progress', {}, admin)).toEqual({ count: 100, state: 'running', going: true });
    await expect(app.call('recounts.start', { rate: 91 }, admin)).rejects.toMatchObject({ code: 'going', status: 409 });
    await app.db.insert('orders', { title: 'Новая заявка', amount: 10 }); // пришла во время пересчёта
    await app.pass(0);
    expect(await app.call('recounts.progress', {}, admin)).toEqual({ count: 251, state: 'done', going: false });
    expect(app.rows('orders').every((order) => order.rub === order.amount * 90)).toBe(true);
  });

  test('остановившийся пересчёт продолжается с того же места и никого не считает дважды', async () => {
    const app = await filled(250);
    await app.call('recounts.start', { rate: 90 }, admin);
    await app.next();
    await app.refuse();
    expect(await app.call('recounts.progress', {}, admin)).toEqual({ count: 100, state: 'running', going: false });
    await app.call('recounts.resume', {}, admin);
    await expect(app.call('recounts.resume', {}, admin)).rejects.toMatchObject({ code: 'going' });
    await app.pass(0);
    expect(await app.call('recounts.progress', {}, admin)).toEqual({ count: 250, state: 'done', going: false });
    await expect(app.call('recounts.resume', {}, admin)).rejects.toMatchObject({ code: 'nothing' });
  });

  test('новый пересчёт проходит по всем заявкам заново, ровно полная порция тоже заканчивается', async () => {
    const app = await filled(100);
    for (const rate of [90, 95]) {
      await app.call('recounts.start', { rate }, admin);
      await app.pass(0);
      expect(await app.call('recounts.progress', {}, admin)).toEqual({ count: 100, state: 'done', going: false });
      expect(app.rows('orders').every((order) => order.rub === order.amount * rate)).toBe(true);
    }
  });

  test('запускает только администратор', async () => {
    const app = await filled(1);
    await expect(app.call('recounts.start', { rate: 90 }, maria)).rejects.toMatchObject({ code: 'forbidden', status: 403 });
    expect(app.pending()).toEqual([]);
  });
});

describe('рассылка с согласованием', () => {
  const anna = { id: '31', audiences: ['approvers'] };
  const users = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, n) => String(from + n));

  type Answer = number | { status: number; retryAfter: number };

  /** Рассылка Марии на согласовании и всё, что бот отправил: кому и что. `answer` отвечает за Пачку, без него она принимает всё. */
  async function prepared(list: string[], answer: (user: number) => Answer | Promise<Answer> = () => 201) {
    const sent: [number, string][] = [];
    let requests = 0;
    const app = await memory(dir, {
      pachca: async ({ body: { message } }) => {
        requests++;
        const given = await answer(message.entity_id);
        const reply = typeof given === 'number' ? { status: given } : given;
        if (reply.status !== 201) return reply;
        sent.push([message.entity_id, message.content]);
        return { ...reply, data: { data: { id: 1000 + sent.length } } };
      },
    });
    const id = await app.call('mailings.create', { text: 'В пятницу офис закрыт', users: list }, maria);
    /** Сколько адресатов в каждом состоянии. */
    const states = () => {
      const count: Record<string, number> = {};
      for (const { state } of app.rows('recipients')) count[state] = (count[state] ?? 0) + 1;
      return count;
    };
    const mailing = () => app.rows('mailings')[0]!;
    const approve = () => app.call('mailings.decide', { id, revision: mailing().revision, approved: true }, anna);
    return { app, id, sent, states, mailing, approve, to: () => sent.map(([user]) => user), requests: () => requests };
  }

  test('решение закрыто аудиторией, автор свою рассылку не согласует', async () => {
    expect(json(dir, 'app.json').functions['mailings.decide'].audiences).toEqual(['approvers']);
    const { app, id, sent } = await prepared(['101']);
    await expect(app.call('mailings.decide', { id, revision: 1, approved: true }, { ...maria, audiences: ['approvers'] })).rejects.toMatchObject({ code: 'own', status: 403 });
    await expect(app.call('mailings.get', { id }, timur)).rejects.toMatchObject({ code: 'not_found', status: 404 });
    expect(await app.call('mailings.get', { id }, anna)).toMatchObject({ revision: 1, state: 'review', recipients: [{ user: '101', state: 'waiting' }] });
    await app.pass(MINUTE);
    expect(sent).toEqual([]);
  });

  test('список: автору свои рассылки, согласующему чужие, которые ждут решения', async () => {
    const { app, id, approve } = await prepared(['101']);
    expect(await app.call('mailings.list', {}, maria)).toMatchObject({ own: [{ _id: id, state: 'review' }], waiting: [] });
    expect(await app.call('mailings.list', {}, { ...maria, audiences: ['approvers'] })).toMatchObject({ own: [{ _id: id }], waiting: [] });
    expect(await app.call('mailings.list', {}, anna)).toMatchObject({ own: [], waiting: [{ _id: id, state: 'review' }] });
    expect(await app.call('mailings.list', {}, timur)).toEqual({ own: [], waiting: [] });
    await approve();
    expect(await app.call('mailings.list', {}, anna)).toEqual({ own: [], waiting: [] });
  });

  test('каждому адресату одно сообщение, повторы из списка убраны, номер сообщения записан', async () => {
    const { app, to, states, mailing, approve } = await prepared([...users(101, 125), '101']);
    await approve();
    await app.pass(0);
    expect(to()).toHaveLength(10); // порция
    await app.pass(MINUTE);
    expect(to()).toEqual(users(101, 125).map(Number));
    expect(states()).toEqual({ sent: 25 });
    expect(app.rows('recipients')[0]).toMatchObject({ user: '101', message: 1001 });
    expect(mailing()).toMatchObject({ state: 'done', decidedBy: '31', misses: 0 });
    expect(app.pending()).toEqual([]);
  });

  test('решение по прежней версии не принимается', async () => {
    const { app, id, sent } = await prepared(['101']);
    await app.call('mailings.edit', { id, revision: 1, text: 'В пятницу офис открыт', users: ['101', '102'] }, maria);
    await expect(app.call('mailings.decide', { id, revision: 1, approved: true }, anna)).rejects.toMatchObject({ code: 'changed', status: 409 });
    await expect(app.call('mailings.edit', { id, revision: 1, text: 'Старая вкладка', users: ['101'] }, maria)).rejects.toMatchObject({ code: 'changed' });
    await expect(app.call('mailings.edit', { id, revision: 2, text: 'Чужая правка', users: ['101'] }, timur)).rejects.toMatchObject({ code: 'not_found' });
    expect(sent).toEqual([]);
    await app.call('mailings.decide', { id, revision: 2, approved: true }, anna);
    await expect(app.call('mailings.decide', { id, revision: 2, approved: true }, anna)).rejects.toMatchObject({ code: 'changed' });
    await app.pass(MINUTE);
    expect(sent).toEqual([[101, 'В пятницу офис открыт'], [102, 'В пятницу офис открыт']]);
  });

  test('правка во время отправки останавливает остаток до нового решения, получившим второй раз не пишет', async () => {
    const { app, id, sent, to } = await prepared(users(101, 125));
    await app.call('mailings.decide', { id, revision: 1, approved: true }, anna);
    await app.pass(0);
    await app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: [...users(101, 112), '200'] }, maria);
    expect(app.rows('mailings')[0]).toMatchObject({ state: 'review', revision: 2 });
    expect(app.rows('mailings')[0]).not.toHaveProperty('decidedBy');
    await app.pass(MINUTE);
    expect(sent).toHaveLength(10);
    await app.call('mailings.decide', { id, revision: 2, approved: true }, anna);
    await app.pass(MINUTE);
    expect(to()).toEqual([...users(101, 112), '200'].map(Number));
    expect(sent.slice(10).every(([, text]) => text === 'Новый текст')).toBe(true);
  });

  test('правка посреди порции: следующего сообщения с прежним текстом нет', async () => {
    let edit = async (): Promise<void> => {};
    const { app, id, sent, states, approve } = await prepared(users(101, 110), async (user) => {
      if (user === 103) await edit();
      return 201;
    });
    edit = () => app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: users(101, 110) }, maria);
    await approve();
    await app.pass(MINUTE);
    expect([sent.length, states()]).toEqual([3, { sent: 3, waiting: 7 }]);
    await approve();
    await app.pass(MINUTE);
    expect(sent.map(([, text]) => text)).toEqual([...Array(3).fill('В пятницу офис закрыт'), ...Array(7).fill('Новый текст')]);
  });

  test('прежняя цепочка после нового решения вторую не заводит', async () => {
    const { app, id, to } = await prepared(users(101, 125));
    await app.call('mailings.decide', { id, revision: 1, approved: true }, anna);
    await app.pass(0);
    await app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: users(101, 125) }, maria);
    await app.call('mailings.decide', { id, revision: 2, approved: true }, anna);
    await app.pass(6_000); // за это время новая цепочка успевает две порции: сразу и через пять секунд
    expect(app.pending().filter((fn) => fn === 'mailings.portion')).toHaveLength(1);
    await app.pass(MINUTE);
    expect(to()).toEqual(users(101, 125).map(Number));
  });

  test('возвращённая рассылка не уходит, правка снова отдаёт её на согласование', async () => {
    const { app, id, sent } = await prepared(['101']);
    await app.call('mailings.decide', { id, revision: 1, approved: false }, anna);
    expect([app.rows('mailings')[0]!.state, app.pending()]).toEqual(['returned', []]);
    await app.call('mailings.edit', { id, revision: 1, text: 'Поправила', users: ['101'] }, maria);
    expect(app.rows('mailings')[0]).toMatchObject({ state: 'review', revision: 2 });
    expect(sent).toEqual([]);
  });

  test('отказ по одному адресату остальных не держит, правка ставит его в очередь снова', async () => {
    let fired = true;
    const { app, id, to, states, mailing, approve } = await prepared(['101', '102', '103'], (user) => (user === 101 && fired ? 404 : 201));
    await approve();
    await app.pass(0);
    expect(states()).toEqual({ failed: 1, sent: 2 });
    await app.pass(MINUTE);
    expect(mailing()).toMatchObject({ state: 'done', misses: 0 });
    fired = false;
    await app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: ['101', '102'] }, maria);
    await approve();
    await app.pass(MINUTE);
    expect(to()).toEqual([102, 103, 101]);
  });

  test('429 со сроком: рассылка продолжается, когда он прошёл, не раньше', async () => {
    const open = Date.now() + 20_000;
    const { app, to, states, mailing, approve, requests } = await prepared(users(101, 130), () => (Date.now() < open ? { status: 429, retryAfter: 20 } : 201));
    await approve();
    await app.pass(19_999);
    expect([states(), requests()]).toEqual([{ waiting: 30 }, 1]);
    await app.pass(1);
    expect(to()).toHaveLength(10);
    await app.pass(MINUTE);
    expect(to()).toEqual(users(101, 130).map(Number));
    expect(mailing()).toMatchObject({ state: 'done', misses: 0 });
  });

  test('429 со сроком дольше минуты: рассылка останавливается сразу, а продолженная раньше срока ждёт его', async () => {
    const open = Date.now() + HOUR;
    const { app, to, states, mailing, approve, requests } = await prepared(users(101, 130), () =>
      Date.now() < open ? { status: 429, retryAfter: Math.ceil((open - Date.now()) / 1000) } : 201
    );
    await approve();
    await app.pass(MINUTE);
    expect([states(), requests(), mailing().state]).toEqual([{ waiting: 30 }, 1, 'stopped']);
    expect(mailing().pausedUntil).toBe(open);
    expect(app.pending()).toEqual([]);
    await approve();
    await app.pass(HOUR - MINUTE - 1);
    expect([requests(), mailing().state]).toEqual([1, 'sending']);
    await app.pass(MINUTE);
    expect(to()).toEqual(users(101, 130).map(Number));
    expect(mailing().state).toBe('done');
  });

  test('429 без срока: ждёт вся рассылка, пауза растёт, потом сообщение получают все', async () => {
    const open = Date.now() + 2 * MINUTE;
    const { app, to, states, mailing, approve, requests } = await prepared(users(101, 130), () => (Date.now() < open ? 429 : 201));
    await approve();
    await app.pass(2 * MINUTE);
    expect([states(), requests()]).toEqual([{ waiting: 30 }, 2]); // сразу и через минуту
    await app.pass(2 * MINUTE); // третья попытка через две минуты после второй
    expect(to()).toEqual(users(101, 130).map(Number));
    expect(mailing().state).toBe('done');
  });

  test('429 без срока: после трёх попыток рассылка останавливается без отказов, продолжает её согласующий', async () => {
    let closed = true;
    const { app, id, to, states, mailing, approve, requests } = await prepared(users(101, 130), () => (closed ? 429 : 201));
    await approve();
    await app.pass(4 * MINUTE); // попытки сразу, через минуту и ещё через две
    expect([states(), requests(), mailing().state]).toEqual([{ waiting: 30 }, 3, 'stopped']);
    expect(app.pending()).toEqual([]);
    expect(await app.call('mailings.list', {}, anna)).toMatchObject({ waiting: [{ _id: id, state: 'stopped' }] });
    closed = false;
    await approve();
    await app.pass(2 * MINUTE - 1); // третья пауза, три минуты, ещё идёт
    expect([to(), mailing().state]).toEqual([[], 'sending']);
    await app.pass(MINUTE);
    expect(to()).toEqual(users(101, 130).map(Number));
    expect(mailing().state).toBe('done');
  });

  test('сбой на минуту оставляет неизвестным исход одного адресата, а не всего списка', async () => {
    const open = Date.now() + MINUTE;
    const { app, id, to, states, mailing, approve } = await prepared(users(101, 220), () => (Date.now() < open ? 502 : 201));
    await approve();
    await app.pass(5 * MINUTE);
    expect(states()).toEqual({ sending: 1, sent: 119 });
    expect(to()).toEqual(users(102, 220).map(Number));
    expect(mailing().state).toBe('done');
    expect(app.rows('_scheduled').filter((job) => job.state === 'failed').map((job) => job.fn)).toEqual(['mailings.deliver']); // причина в журнале

    // Сотрудник узнал, что сообщение не дошло: оно уйдёт после нового решения
    await app.call('mailings.resolve', { id, users: ['101'], delivered: false }, maria);
    expect(mailing()).toMatchObject({ state: 'review', revision: 1 });
    await app.pass(MINUTE);
    expect(to()).not.toContain(101);
    await approve();
    await app.pass(MINUTE);
    expect(states()).toEqual({ sent: 120 });
    expect(to()).toHaveLength(120);
  });

  test('связи нет долго: рассылка останавливается, неизвестны трое, исход записывает сотрудник', async () => {
    let down = true;
    const { app, id, to, states, mailing, approve } = await prepared(users(101, 130), () => {
      if (down) throw new Error('соединение оборвалось');
      return 201;
    });
    await approve();
    await app.pass(0);
    await expect(app.call('mailings.resolve', { id, users: ['101'], delivered: false }, maria)).rejects.toMatchObject({ code: 'going', status: 409 });
    await app.pass(HOUR);
    expect([states(), mailing().state]).toEqual([{ sending: 3, waiting: 27 }, 'stopped']);

    await expect(app.call('mailings.resolve', { id, users: ['101'], delivered: true }, timur)).rejects.toMatchObject({ code: 'not_found' });
    await app.call('mailings.resolve', { id, users: ['101', '130'], delivered: true }, maria); // 130 ещё ждёт, его это не меняет
    await app.call('mailings.resolve', { id, users: ['102'], delivered: false }, anna);
    expect([states(), mailing().state]).toEqual([{ sent: 1, waiting: 28, sending: 1 }, 'stopped']);
    down = false;
    await approve();
    await app.pass(MINUTE);
    expect(to()).toEqual([102, ...users(104, 130).map(Number)]); // 103 так и остался неизвестным, ему код не пишет
    expect(states()).toEqual({ sent: 29, sending: 1 });
  });

  test('остановленную продолжили, а связи всё нет: неизвестных ещё трое, дальше её возвращают автору или правят', async () => {
    const { app, id, states, mailing, approve } = await prepared(users(101, 130), () => {
      throw new Error('соединение оборвалось');
    });
    await approve();
    await app.pass(HOUR);
    await approve();
    await app.pass(HOUR);
    expect([states(), mailing().state]).toEqual([{ sending: 6, waiting: 24 }, 'stopped']);
    await app.call('mailings.decide', { id, revision: 1, approved: false }, anna);
    expect([mailing().state, app.pending()]).toEqual(['returned', []]);

    await app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: users(101, 130) }, maria);
    await approve();
    await app.pass(HOUR);
    expect(mailing().state).toBe('stopped');
    await app.call('mailings.edit', { id, revision: 2, text: 'Новый текст', users: users(101, 130) }, maria);
    expect(mailing()).toMatchObject({ state: 'review', revision: 3 });
    expect(states()).toEqual({ sending: 9, waiting: 21 });
  });

  test.each([
    ['остался в новом списке: получит новый текст', ['101', '102'], [101, 102]],
    ['убран из нового списка: не получит ничего', ['102'], [102]],
  ])('правка, пока Пачка отвечает 429, адресат %s', async (_, list, expected) => {
    let refusals = 1;
    let edit = async (): Promise<void> => {};
    const { app, id, sent, to, states, approve } = await prepared(['101', '103'], async () => {
      if (refusals-- <= 0) return 201;
      await edit();
      return 429;
    });
    edit = () => app.call('mailings.edit', { id, revision: 1, text: 'Новый текст', users: list }, maria);
    await approve();
    await app.pass(MINUTE);
    expect([sent, states()]).toEqual([[], { waiting: list.length }]);
    await approve();
    await app.pass(MINUTE);
    expect(to()).toEqual(expected);
    expect(sent.every(([, text]) => text === 'Новый текст')).toBe(true);
    expect(states()).toEqual({ sent: list.length });
  });
});
