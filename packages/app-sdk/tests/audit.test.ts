import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BuiltApp, BuiltFunctions } from '../src/app.ts';
import type { Contracts } from '../src/build/apps.ts';
import type { Flow, Transition } from '../src/build/transitions.ts';
import { auditPage } from '../src/cli/audit-page.ts';
import { buildAudit, type Audit, type AuditInput } from '../src/cli/audit-report.ts';
import { reportFile } from '../src/cli/files.ts';
import { DEFAULT_LIMITS } from '../src/limits.ts';
import { fakeIo, limitSources } from './io.ts';

const ORDERS = 'lzvwvexo2ccq';
const STOCK = 'qwertyuiop12';
const next = (to: string | null, at: string, use: Transition['use'] = 'returned'): Transition => ({ kind: 'next', to, at, use });
const wait = (to: string | null, at: string, use: Transition['use'] = 'returned'): Transition => ({ kind: 'call', to, at, use });
const flow = (...transitions: Transition[]): Flow => ({ transitions, finishes: true, problems: [] });

const functions: BuiltFunctions = {
  'summary.show': { kind: 'action', docs: 'Собирает сводку <script>alert(1)</script>', callers: { ui: true, api: true }, audiences: ['planners'], calls: ['summary.read'], apps: { crm: { user: ['orders.add'], bot: ['orders.count'] } }, fetch: ['tracker.example.com'] },
  'summary.read': { kind: 'query', docs: 'Читает сводку', db: { read: ['orders', '_scheduled'] } },
  'summary.rules': { kind: 'query', docs: 'Правила', callers: { ui: true }, schedules: { list: true } },
  'summary.plan': { kind: 'mutation', docs: 'Ставит сборку', callers: { ui: true }, db: { write: ['plans'] }, schedules: { user: ['reports.mine'], bot: ['reports.build'] } },
  'reports.mine': { kind: 'job', type: 'action', docs: 'Личный отчёт', pachca: { user: ['messages:create'] } },
  'reports.build': {
    kind: 'job', type: 'action', docs: 'Собирает отчёт', calls: ['reports.pack'], pachca: { bot: ['messages:create'], as: { quiz: ['chats:read'] } },
    steps: {
      page: { type: 'action', docs: 'Страница', fetch: ['api.example.com'] },
      save: { type: 'mutation', docs: 'Запись', db: { read: ['orders'], write: ['reports'] } },
      orphan: { type: 'action', docs: 'Без перехода', files: 'write' },
    },
  },
  'reports.pack': { kind: 'job', type: 'mutation', docs: 'Сжимает', db: { write: ['reports'] } },
  'hooks.order': { kind: 'webhook', docs: 'Новый заказ', webhook: { signature: { header: 'x-sign', secret: 'ORDER_SIGN' } } as never, calls: ['summary.read'] },
  'bot.join': { kind: 'pachcaEvent', docs: 'Кнопка', audiences: ['planners'], match: { event: 'button.click', data: 'join' }, schedules: { user: ['reports.mine'] } },
  'bot.watch': { kind: 'pachcaEvent', docs: 'Все сообщения', match: { event: 'message.new', addressing: ['direct', 'mention', 'none', 'reply'] }, pachca: { bot: ['messages:read'] } },
  'cards.day': { kind: 'widget', docs: 'Карточка', calls: ['summary.read', 'summary.show'] },
};
const built: BuiltApp = {
  functions,
  audiences: { planners: { name: 'Планировщики', docs: 'Кто ведёт план' } },
  connectors: { tracker: { hosts: ['tracker.example.com'], scopes: ['read:issues'] } },
  connections: { 'api.example.com': { secret: 'ORDERS_KEY', header: 'Authorization', prefix: 'Bearer ' } },
  bots: { quiz: { scopes: ['chats:read', 'messages:create'] } },
  crons: { nightly: { name: 'Ночная сборка', handler: 'reports.build', as: 'bot', cron: '0 3 * * *', args: { chat: 'секретный чат 777' } } },
  browser: ['tiles.example.com'],
};
const contracts: Contracts = {
  crm: {
    id: ORDERS,
    functions: {
      'orders.add': { kind: 'mutation', docs: 'Внутреннее описание CRM', args: {}, returns: {}, scopes: ['messages:create', 'profile:read'], connectors: [{ app_id: STOCK, name: 'stock', scopes: ['write:items'] }] },
      'orders.count': { kind: 'query', args: {}, returns: {} },
      'orders.unused': { kind: 'query', docs: 'Не вызываем', args: {}, returns: {} },
    },
  },
};
const flows = new Map([
  ['reports.build', flow(next('page', 'server/reports.ts:10'))],
  ['reports.build, шаг page', flow(next('page', 'server/reports.ts:20'), next('save', 'server/reports.ts:21'), wait('reports.pack', 'server/reports.ts:22', 'field'), next(null, 'server/reports.ts:23'))],
  ['reports.build, шаг save', flow()],
  ['reports.build, шаг orphan', flow()],
  ['reports.mine', flow()],
  ['reports.pack', flow()],
]);

const auditOf = (over: Partial<AuditInput> = {}) =>
  buildAudit({
    app: { id: 'bcdefa123456', name: 'Дашборд', mode: 'production' }, at: new Date('2026-12-27T06:00:00Z'), sdk: '1.0.0', protocol: 7,
    built, contracts, flows, hidden: new Map(), limits: { values: DEFAULT_LIMITS, source: limitSources('args_bytes'), receivedAt: '2026-12-27T06:00:00.000Z' },
    problems: [], warnings: [], dynamic: [],
    online: { status: 'full', reasons: [], problems: [], bots: [{ name: 'quiz', scopes: ['chats:read', 'messages:create'], users: [], connected: true, missing: ['messages:create'] }], live: ['crm'], closed: {}, freshLimits: true },
    ...over,
  });
const audit = auditOf();
const node = (id: string, a: Audit = audit) => a.nodes.find((n) => n.id === id)!;
const entry = (id: string) => audit.entries.find((e) => e.node === id)!;
const reverse = (kind: string, key: string, a: Audit = audit) => a.reverse.find((r) => r.kind === kind && r.key === key)!;
/** Путь текстом: `summary.plan > schedule bot reports.build`, `…` в начале у уже показанного. */
const paths = (r: { paths: Audit['reverse'][number]['paths'] }) =>
  r.paths.map((p) => `${p.repeat ? '… ' : ''}${p.steps.map((s) => [s.by, s.as, s.node].filter(Boolean).join(' ')).join(' > ')}`);

describe('точки входа', () => {
  test('источник, аудитории и возможные исполнители', () => {
    expect(audit.entries.map((e) => [e.node, e.sources.join(), e.actors.join()])).toEqual([
      ['bot.join', 'event', 'user'],
      ['bot.watch', 'event', 'bot'],
      ['cards.day', 'widget', 'user'],
      ['hooks.order', 'webhook', 'bot'],
      ['reports.build', 'cron', 'bot'],
      ['summary.plan', 'ui', 'user'],
      ['summary.rules', 'ui', 'user'],
      ['summary.show', 'ui,api', 'user'],
    ]);
    expect(entry('summary.show')).toMatchObject({ owner: { id: 'bcdefa123456', name: 'Дашборд' }, audiences: ['planners'] });
  });

  test('открытый внешнему API метод без личных прав вызывает и бот другого приложения', () => {
    const open = auditOf({ built: { ...built, functions: { 'a.list': { kind: 'query', docs: 'Список', callers: { api: true } } }, crons: {} } });
    expect(open.entries[0]!.actors).toEqual(['user', 'other_bot']);
  });

  test('событие: условие, аудитории, исполнитель, личные права и постановки отдельно', () => {
    expect(entry('bot.join')).toMatchObject({ event: { event: 'button.click', data: 'join' }, audiences: ['planners'], actors: ['user'] });
    expect(node('bot.join').total).toMatchObject({ user: ['messages:create'], schedules: { user: ['reports.mine'], bot: [] } });
    expect(entry('bot.watch')).toMatchObject({ event: { event: 'message.new', addressing: ['direct', 'mention', 'none', 'reply'] }, actors: ['bot'] });
  });

  test('расписание из кода: правило без аргументов', () => {
    expect(entry('reports.build').crons).toEqual([{ key: 'nightly', name: 'Ночная сборка', cron: '0 3 * * *', interval: null }]);
  });
});

describe('связи', () => {
  const from = (id: string) => audit.edges.filter((e) => e.from === id).map(({ from: _, ...e }) => e);

  test('переходы к шагам, вложенное задание и цель, которой не видно', () => {
    expect(from('reports.build/page')).toEqual([
      { to: 'reports.build/page', kind: 'step', as: null, separate: false, state: 'found', at: 'server/reports.ts:20' },
      { to: 'reports.build/save', kind: 'step', as: null, separate: false, state: 'found', at: 'server/reports.ts:21' },
      { to: null, kind: 'step', as: null, separate: false, state: 'unknown', at: 'server/reports.ts:23' },
    ]);
    expect(audit.check.unknown).toEqual([{ node: 'reports.build/page', at: 'server/reports.ts:23', reason: 'target' }]);
  });

  test('calls объявлен у входа, а вызова в нём не видно: связь неизвестна', () => {
    expect(from('reports.build')).toContainEqual({ to: 'reports.pack', kind: 'job', as: null, separate: false, state: 'unknown', at: null });
  });

  test('расписание это отдельный запуск со своим исполнителем, кнопка виджета отдельный вызов', () => {
    expect(from('summary.plan')).toEqual([
      { to: 'reports.mine', kind: 'schedule', as: 'user', separate: true, state: 'found', at: null },
      { to: 'reports.build', kind: 'schedule', as: 'bot', separate: true, state: 'found', at: null },
    ]);
    expect(from('cards.day').map((e) => [e.kind, e.to, e.separate])).toEqual([['call', 'summary.read', false], ['button', 'summary.show', true]]);
  });

  test('помощник без типа и задание, объявленное не в файле server/', () => {
    const hidden = auditOf({ hidden: new Map([['reports.build', 'server/reports.ts:11']]), flows: new Map([...flows].filter(([at]) => at !== 'reports.mine')) });
    expect(hidden.check.unknown).toContainEqual({ node: 'reports.build', at: 'server/reports.ts:11', reason: 'helper' });
    expect(hidden.check.unknown).toContainEqual({ node: 'reports.mine', at: null, reason: 'declaration' });
  });
});

describe('возможности', () => {
  test('суммарные права: вызовы, личные расписания и методы других приложений от сотрудника', () => {
    expect(node('summary.show').direct).toMatchObject({ read: [], user: ['messages:create', 'profile:read'], hosts: ['tracker.example.com'] });
    expect(node('summary.show').total).toMatchObject({
      read: ['_scheduled', 'orders'], user: ['messages:create', 'profile:read'],
      connectors: [{ app: null, name: 'tracker', scopes: ['read:issues'] }, { app: STOCK, name: 'stock', scopes: ['write:items'] }],
      apps: [{ app: 'crm', fn: 'orders.add', as: 'user' }, { app: 'crm', fn: 'orders.count', as: 'bot' }],
    });
    expect(node('summary.plan').total!.user).toEqual(['messages:create']);
  });

  test('работа бота по расписанию в права поставившего не входит, а шаги задания входят все', () => {
    expect(node('summary.plan').total).toMatchObject({ write: ['plans'], bot: [], bots: [], hosts: [], schedules: { user: ['reports.mine'], bot: ['reports.build'] } });
    expect(node('reports.build').total).toMatchObject({ read: ['orders'], write: ['reports'], files: 'write', hosts: ['api.example.com'], bot: ['messages:create'], bots: [{ name: 'quiz', scopes: ['chats:read'] }] });
    expect(node('reports.build/save')).toMatchObject({ step: 'save', type: 'mutation', total: null, direct: { read: ['orders'], write: ['reports'] } });
  });

  test('чтение правил через ctx.schedules.list отличается от чтения таблицы _scheduled', () => {
    expect(node('summary.rules').direct).toMatchObject({ read: [], schedules: { list: true } });
    expect(node('summary.read').direct).toMatchObject({ read: ['_scheduled', 'orders'], schedules: { list: false } });
    expect(reverse('schedules', 'list').by).toEqual([{ node: 'summary.rules', mode: null, via: null }]);
    expect(reverse('table', '_scheduled').by).toEqual([{ node: 'summary.read', mode: 'read', via: null }]);
  });

  test('исполнители доходят по связям, расписание их меняет', () => {
    expect(node('summary.read').actors).toEqual(['user', 'bot']);
    expect(node('reports.mine').actors).toEqual(['user']);
    expect(node('reports.pack').actors).toEqual(['bot']);
  });
});

describe('обратный поиск', () => {
  test('право, которого требует метод другого приложения, ведёт через этот метод', () => {
    const r = reverse('user', 'messages:create');
    expect(r.by).toEqual([{ node: 'reports.mine', mode: null, via: null }, { node: 'summary.show', mode: null, via: 'crm:orders.add' }]);
    expect(paths(r)).toEqual(['bot.join > schedule user reports.mine', 'summary.plan > schedule user reports.mine', 'summary.show > app user crm:orders.add', 'cards.day > button summary.show > app user crm:orders.add']);
  });

  test('цикл шагов: ссылка на уже показанный узел', () => {
    expect(paths(reverse('host', 'api.example.com'))).toEqual([
      'reports.build > step reports.build/page',
      'summary.plan > schedule bot reports.build > step reports.build/page',
      '… reports.build/page > step reports.build/page',
    ]);
  });

  test('шаг без перехода: право видно, путь от самого задания', () => {
    expect(paths(reverse('files', 'write'))).toEqual(['reports.build > step reports.build/orphan', 'summary.plan > schedule bot reports.build > step reports.build/orphan']);
  });

  test('бот, задание и таблица называют режим', () => {
    expect(reverse('linked_bot', 'quiz').by).toEqual([{ node: 'reports.build', mode: 'chats:read', via: null }]);
    expect(reverse('job', 'reports.build').by).toEqual([{ node: 'summary.plan', mode: 'bot', via: null }]);
    expect(reverse('job', 'reports.pack').by).toContainEqual({ node: 'reports.build', mode: 'job', via: null });
    expect(reverse('table', 'reports').by.map((x) => [x.node, x.mode])).toEqual([['reports.build/save', 'write'], ['reports.pack', 'write']]);
  });
});

describe('граница с другим приложением и проверка', () => {
  const [add, count] = audit.external;

  test('о методе известны требования, личные входы с владельцем и доступ', () => {
    expect(add).toEqual({ app: { id: ORDERS, name: 'crm' }, fn: 'orders.add', as: 'user', scopes: ['messages:create', 'profile:read'], connectors: [{ app: STOCK, name: 'stock', scopes: ['write:items'] }], contract: 'live', access: 'per_user', by: ['summary.show'] });
    expect(count).toMatchObject({ fn: 'orders.count', as: 'bot', access: 'open' });
    const of = (online: Partial<AuditInput['online']>) => auditOf({ online: { ...base, ...online } }).external[1]!;
    const base = { status: 'partial' as const, reasons: [], problems: [], bots: null, live: ['crm'], closed: null, freshLimits: false };
    expect(of({}).access).toBe('unchecked');
    expect(of({ closed: { crm: ['orders.count'] } }).access).toBe('closed');
    expect(of({ live: [], closed: {} })).toMatchObject({ access: 'unchecked', contract: 'saved' });
  });

  test('ни секретов, ни аргументов, ни описаний чужих методов, ни команд с чужими аудиториями', () => {
    const closed = auditOf({ online: { status: 'full', reasons: [], problems: [{ kind: 'access', text: 'боту 1 не открыта orders.count (crm)', fix: 'pachca apps update-access x --rules [{"users":[4242]}]' }], bots: [], live: ['crm'], closed: { crm: ['orders.count'] }, freshLimits: true } });
    const json = JSON.stringify(closed);
    for (const secret of ['секретный чат', 'ORDERS_KEY', 'ORDER_SIGN', 'Внутреннее описание CRM', 'orders.unused', '4242']) {
      expect(json).not.toContain(secret);
      expect(auditPage(closed)).not.toContain(secret);
    }
    expect(closed.check).toMatchObject({ ok: false, problems: ['боту 1 не открыта orders.count (crm)'] });
  });

  test('подключение бота без части прав и лимиты: число, единица, источник, к чему относится', () => {
    expect(audit.check.bots).toEqual([{ name: 'quiz', scopes: ['chats:read', 'messages:create'], connected: true, missing: ['messages:create'], by: ['reports.build'] }]);
    const limit = (key: string) => audit.limits.items.find((x) => x.key === key)!;
    expect(audit.limits).toMatchObject({ receivedAt: '2026-12-27T06:00:00.000Z', fresh: true });
    expect(limit('args_bytes')).toMatchObject({ value: DEFAULT_LIMITS.args_bytes, unit: 'bytes', source: 'company' });
    expect(limit('job_timeout_ms')).toMatchObject({ unit: 'ms', source: 'default', applies: ['reports.build', 'reports.mine', 'reports.pack'] });
    expect(limit('fetch_request_bytes').applies).toEqual(['reports.build', 'summary.show']);
    expect(limit('job_depth').unit).toBe('count');
  });
});

describe('страница', () => {
  const html = auditPage(audit);

  test('строится из JSON: разобранный обратно отчёт даёт ту же страницу', () => {
    expect(auditPage(JSON.parse(JSON.stringify(audit)) as Audit)).toBe(html);
  });

  test('один файл без скриптов и внешних адресов, разметка из описания видна текстом', () => {
    expect(html).toContain('Собирает сводку &#60;script&#62;alert(1)&#60;/script&#62;');
    expect(html).not.toMatch(/<script|<link|<img|<iframe|\son\w+=|javascript:|https?:\/\/|url\(|@import/i);
    expect(html).toContain("default-src 'none'");
  });

  test('каждый узел, связь и право из JSON есть на странице, ссылки ведут внутрь неё', () => {
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    expect(ids.size).toBe([...html.matchAll(/ id="/g)].length);
    for (const n of audit.nodes) expect(ids).toContain(`n-${n.id}`);
    for (const [, href] of html.matchAll(/ href="([^"]*)"/g)) {
      expect(href).toMatch(/^#/);
      expect(ids).toContain(href!.slice(1));
    }
    for (const e of audit.edges) if (e.at) expect(html).toContain(e.at);
    for (const r of audit.reverse) expect(html).toContain(r.kind === 'schedules' ? 'ctx.schedules.list' : r.key.replace(':', r.kind === 'app' || r.kind === 'connector' ? '.' : ':'));
    for (const x of audit.limits.items) expect(html).toContain(x.key);
    expect(html).toContain('Ночная сборка');
  });

  test('путь к праву читается строкой от исполнителя', () => {
    const text = html.replace(/<[^>]+>/g, '');
    expect(text).toContain('Сотрудник → Дашборд → summary.show → crm.orders.add (.user) → messages:create');
    expect(text).toContain('Сотрудник → Дашборд → summary.plan → расписание от бота → reports.build → reports.build/page → api.example.com');
  });

  test('неполная проверка и лимиты без ответа Пачки названы', () => {
    const offline = auditPage(auditOf({
      limits: { values: DEFAULT_LIMITS, source: limitSources() },
      online: { status: 'skipped', reasons: [{ kind: 'login', text: 'нет входа', who: 'Войти может администратор', unchecked: ['лимиты пространства'] }], problems: [], bots: null, live: [], closed: null, freshLimits: false },
    }));
    for (const text of ['неполная, с Пачкой ничего не сверено', 'нет входа. Не сверено: лимиты пространства. Войти может администратор', 'значения по умолчанию из SDK, у Пачки не получены', 'проверка неполная', 'сохранённый, с Пачкой не сверен', 'не проверено']) {
      expect(offline).toContain(text);
    }
  });
});

test('--json пишется в новый файл и поверх прежнего отчёта, но не поверх файлов приложения', () => {
  const { dir } = fakeIo();
  const file = (to: string) => reportFile(dir, to, 'json', 'audit.json');
  writeFileSync(join(dir, 'package.json'), '{"version":"1.0.0"}');
  writeFileSync(join(dir, 'old.json'), JSON.stringify(audit));
  mkdirSync(join(dir, 'public'));
  for (const to of ['package.json', 'public/audit.json', 'src/a.json', 'audit.html', '']) expect(() => file(to), to).toThrow('--json <файл>: укажите файл .json');
  expect(file('old.json')).toBe(join(dir, 'old.json'));
  expect(file('out/audit.json')).toBe(join(dir, 'out', 'audit.json'));
  expect(existsSync(join(dir, 'out'))).toBe(false);
  expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe('{"version":"1.0.0"}');
});
