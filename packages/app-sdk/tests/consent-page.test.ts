import { describe, expect, test } from 'vitest';
import { consentPage, type ConsentPage } from '../src/cli/consent-page.ts';
import { affectedText, eventActor, matchText, queueText, rightsRows } from '../src/cli/report.ts';

const first: ConsentPage = {
  name: 'Заявки <script>alert(1)</script>',
  app: 'k3x9q2m7a1bz',
  mode: 'production',
  first: true,
  at: new Date('2026-12-02T09:30:00Z'),
  items: [
    { kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create' },
    { kind: 'net', text: 'Запросы на api.crm.ru', scope: 'api.crm.ru' },
    { kind: 'warn', text: 'Читает переписку и ходит во внешнюю сеть' },
  ],
  entries: [
    { fn: 'requests.add', kind: 'mutation', rights: { callers: ['ui', 'api'], write: ['requests'] } },
    { fn: 'requests.onClick', kind: 'pachcaEvent', match: { event: 'button.click', data: 'approve' }, rights: { callers: ['event:button.click'], bot: ['messages:create'] } },
  ],
  diff: [
    { fn: 'requests.add', status: 'added', added: { callers: ['ui', 'api'], write: ['requests'] } },
    { fn: 'requests.onClick', status: 'added', match: { event: 'button.click', data: 'approve' }, added: { callers: ['event:button.click'], bot: ['messages:create'] } },
  ],
  migrations: ['Таблица requests создана'],
  queue: [],
  affected: [],
  docs: { 'requests.add': 'Создаёт заявку & зовёт "согласующего"' },
  command: "npx pachca-app ship --approve-consent-screen k3x9q2m7a1bz:f6c09adba0c0ef89 --name 'Мои заявки'",
};
const count = (html: string, part: string) => html.split(part).length - 1;

describe('страница согласия', () => {
  test('первая загрузка: права, точки входа, база и команда', () => {
    const html = consentPage(first);
    for (const text of [
      'Отправка сообщений <code>messages:create</code>', 'Запросы на api.crm.ru</li>', 'обратите внимание',
      '<code>requests.add</code> <span class="kind">мутация</span>', '<dt>запускает</dt><dd>экран, API</dd>', '<dt>пишет</dt><dd>requests</dd>', '<dt>условие</dt><dd>кнопка &#34;approve&#34;</dd>', '<dt>исполнитель</dt><dd>сотрудник</dd>', 'событие button.click',
      'Таблица requests создана', 'рабочее приложение', '--approve-consent-screen k3x9q2m7a1bz:f6c09adba0c0ef89',
    ]) expect(html).toContain(text);
    // страницу из CI читают в другом поясе
    expect(html).toMatch(/<dt>составлен<\/dt><dd>2 декабря 2026 г\..* (UTC|GMT)[^<]*<\/dd>/);
    // хэш прав схему базы не включает
    expect(html).toContain('Изменения базы и код команда второй раз не сверяет');
    // сравнивать не с чем: ни пометок, ни второго списка тех же точек входа
    expect(html).not.toContain('class="mark new"');
    expect(html).not.toContain('<details>');
  });

  test('тексты приложения не становятся разметкой', () => {
    const html = consentPage(first);
    expect(html).not.toContain('<script');
    expect(html).toContain('Заявки &#60;script&#62;');
    expect(html).toContain('Создаёт заявку &#38; зовёт &#34;согласующего&#34;');
    expect(html).toContain('--name &#39;Мои заявки&#39;');
  });

  test('один файл без внешних запросов, светлая и тёмная тема', () => {
    const html = consentPage(first);
    expect(html).toContain("default-src 'none'; style-src 'unsafe-inline'");
    expect(html).not.toMatch(/https?:|src=|href=|url\(|@import/);
    expect(html).toContain('color-scheme: light dark');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
  });

  test('обновление копии: что добавилось и убралось, все точки входа отдельным списком', () => {
    const html = consentPage({
      ...first,
      mode: 'staging',
      first: false,
      items: [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create', new: true }, { kind: 'user', text: 'Список чатов', scope: 'chats:read', removed: true }],
      diff: [
        { fn: 'requests.add', status: 'changed', added: { fetch: ['api.crm.ru'] }, removed: { fetch: ['old.crm.ru'] } },
        { fn: 'requests.onClick', status: 'changed', match: { event: 'button.click' } },
        { fn: 'requests.old', status: 'removed', removed: { callers: ['ui'] } },
      ],
      migrations: [],
    });
    expect(html).toContain('копия staging');
    expect(html).toContain('<span class="mark new">новое</span>');
    expect(html).toContain('<span class="mark gone">убрано</span>');
    expect(html).toContain('Добавлено</p><dl><div><dt>сеть</dt><dd>api.crm.ru</dd></div></dl><p class="part">Убрано</p><dl><div><dt>сеть</dt><dd>old.crm.ru</dd></div></dl>');
    expect(html).toContain('Теперь</p><dl><div><dt>условие</dt><dd>любая кнопка</dd></div><div><dt>исполнитель</dt><dd>сотрудник</dd></div></dl></li>');
    expect(html).toContain('<code>requests.old</code> <span class="mark gone">убрана</span>');
    expect(html).toContain('<summary>Все точки входа: 2</summary>');
    expect(count(html, 'Без изменений.')).toBe(1);
  });

  test('запуски, которые версия завершит, и затронутые приложения отдельными разделами, без них разделов нет', () => {
    expect(consentPage(first)).not.toMatch(/<h2>(Очередь|Потребители)<\/h2>/);
    const html = consentPage({
      ...first,
      queue: [{ fn: 'orders.sync', step: 'save', count: 2, reason: 'orders.sync, шаг save: обработчик был action, стал mutation' }],
      affected: [{ app_id: 'm4n8r1t6c2qx', app_name: 'Дашборд <b>', fn: 'index.open', target_fn: 'requests.add', as: 'user', reason: 'нужны новые права сотрудника chats:read', new_scopes: ['chats:read'], new_connectors: ['sentry'] }],
    });
    expect(html).toContain('<h2>Очередь</h2>');
    expect(html).toContain('<li>orders.sync, шаг save: 2 запуска. Причина: обработчик был action, стал mutation</li>');
    expect(html).toContain('<li>Дашборд &#60;b&#62;: index.open вызывает requests.add от имени пользователя. Причина: нужны новые права сотрудника chats:read. Новое согласие: вход в sentry</li>');
  });

  test('права прежние; Пачка не прислала точки входа: раздела нет, база на месте', () => {
    const html = consentPage({ ...first, first: false, entries: undefined, diff: undefined });
    expect(html).toContain('Права прежние, изменилось другое.');
    expect(html).not.toContain('Точки входа');
    expect(html).toContain('<h2>База</h2>\n<ul>\n<li>Таблица requests создана</li>');
  });
});

test('условие события словами: кнопка, форма и кому адресовано сообщение', () => {
  expect([
    { event: 'button.click', data: 'join' }, { event: 'button.click' }, { event: 'view.submit', callback_id: 'vacation' }, { event: 'view.submit' },
    { event: 'message.new', addressing: ['direct', 'mention', 'reply'] }, { event: 'message.new', addressing: ['none'] },
    { event: 'message.new', addressing: ['direct', 'mention', 'none', 'reply'] }, { event: 'message.new' }, { event: 'video_call.started' },
  ].map(matchText)).toEqual([
    'кнопка "join"', 'любая кнопка', 'форма "vacation"', 'любая форма',
    'сообщения лично боту, с упоминанием бота, в ответ боту', 'сообщения остальные', 'все сообщения', 'все сообщения', 'начало видеозвонка',
  ]);
});

test('исполнитель события: сотрудник только у прямого обращения', () => {
  expect([
    { event: 'button.click' }, { event: 'view.submit', callback_id: 'vacation' }, { event: 'message.new', addressing: ['direct', 'reply'] },
    { event: 'message.new', addressing: ['direct', 'none'] }, { event: 'message.new' }, { event: 'video_call.started' },
  ].map(eventActor)).toEqual(['сотрудник', 'сотрудник', 'сотрудник', 'бот приложения', 'бот приложения', 'бот приложения']);
  expect(rightsRows({ callers: ['event:message.new', 'cron'] }, { event: 'message.new', addressing: ['none'] })).toEqual([
    ['условие', 'сообщения остальные'], ['исполнитель', 'бот приложения'], ['запускает', 'событие message.new, расписание из кода'],
  ]);
});

test('очередь и потребители строкой: запуск без шага, вызов от бота без нового согласия', () => {
  expect(queueText({ fn: 'orders.sync', step: null, count: 1, reason: 'orders.sync: сменился исполнитель.' })).toBe('orders.sync: 1 запуск. Причина: сменился исполнитель');
  expect(queueText({ entry_fn: 'orders.plan', fn: 'orders.sync', step: 'save', count: 2, reason: 'функции orders.plan больше нет' })).toBe('orders.plan → orders.sync, шаг save: 2 запуска. Причина: функции orders.plan больше нет');
  expect(affectedText({ app_id: 'm4n8r1t6c2qx', app_name: 'Дашборд', fn: 'index.sync', target_fn: 'orders.list', as: 'bot', reason: 'функции больше нет', new_scopes: [], new_connectors: [] }))
    .toBe('Дашборд: index.sync вызывает orders.list от бота. Причина: функции больше нет');
});

test('расписания и другие приложения словами', () => {
  expect(rightsRows({ schedules: ['list', 'user:reports.remind', 'bot:reports.refresh'], apps: ['metabase:user:reports.sql'] })).toEqual([
    ['другие приложения', 'metabase reports.sql от имени пользователя'],
    ['расписания', 'читает список, запускает reports.remind от имени пользователя, запускает reports.refresh от бота'],
  ]);
});
