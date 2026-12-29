import { ok } from '../src/server.ts';
// Расписания и исполнитель: кто создаёт правила, чьими правами работает задание, что доходит до платформы.
import { describe, expect, test, vi } from 'vitest';
import { artifactProblems, type BuiltApp, type BuiltFunction } from '../src/app.ts';
import { cronProblem } from '../src/cron.ts';
import { DEFAULT_LIMITS } from '../src/limits.ts';
import { problemText } from '../src/problems.ts';
import { declaredCtx, withDeclarations, type PachcaTransport } from '../src/client.ts';
import { bot } from '../src/rights.ts';
import { cron, type FunctionRef } from '../src/server.ts';

const task: BuiltFunction = { kind: 'job', type: 'action', docs: 'Обрабатывает данные' };
const personal: BuiltFunction = { ...task, docs: 'Читает чаты сотрудника', pachca: { user: ['chats:read'] } };
const problems = (functions: Record<string, BuiltFunction>, rest: Partial<BuiltApp> = {}) => artifactProblems({ db: true, functions, ...rest }, ['_scheduled']).map((p) => problemText(p));

describe('исполнитель на всей цепочке', () => {
  const planner: BuiltFunction = { kind: 'mutation', docs: 'Планирует', schedules: { user: ['m.run'] } };
  const start: BuiltFunction = { kind: 'action', docs: 'Запуск', callers: { ui: true }, calls: ['m.plan'] };
  const direct = { 'm.start': start, 'm.plan': planner, 'm.run': personal };

  test('действие с экрана ставит личное задание через мутацию', () => {
    expect(problems(direct)).toEqual([]);
  });

  test('нажатие кнопки тоже, а фоновое событие и вебхук нет, в любом порядке функций', () => {
    const click: BuiltFunction = { kind: 'pachcaEvent', docs: 'Кнопка', match: { event: 'button.click', data: 'plan' }, calls: ['m.plan'] };
    expect(problems({ ...direct, 'm.click': click })).toEqual([]);
    const watch: BuiltFunction = { kind: 'pachcaEvent', docs: 'Сообщения', match: { event: 'message.new', addressing: ['direct', 'mention', 'none', 'reply'] }, calls: ['m.plan'] };
    const hook: BuiltFunction = { kind: 'webhook', docs: 'Заказы', webhook: { allow: ['10.0.0.1'] }, calls: ['m.plan'] };
    for (const [name, fn] of Object.entries({ 'm.watch': watch, 'm.hook': hook })) {
      const [refusal, ...rest] = problems({ ...direct, [name]: fn });
      expect(rest).toEqual([]);
      expect(refusal).toMatch(new RegExp(`^${name}: m\\.plan: schedules\\.user: .*(нет сотрудника|сотрудника у него нет).*работайте от бота$`));
      expect(problems({ [name]: fn, ...direct })).toEqual([refusal]);
    }
  });

  test('прямое обращение получает всё, что есть у экрана: права, коннектор, личное расписание и чужое приложение', () => {
    const connectors = { sentry: { hosts: ['sentry.example.com'] } };
    const apps = { crm: { id: 'a1b2c3d4e5f6', functions: { 'deals.list': { kind: 'query', args: { type: 'object' as const, properties: {}, required: [], additionalProperties: false } } } } };
    const personalWork = { pachca: { user: ['chats:read'] }, fetch: ['sentry.example.com'], schedules: { user: ['m.run'] }, apps: { crm: { user: ['deals.list'] } } };
    const event = (match: BuiltFunction['match']): BuiltFunction => ({ kind: 'pachcaEvent', docs: 'Обращение', match, ...personalWork });
    const direct: BuiltFunction['match'][] = [
      { event: 'button.click' }, { event: 'view.submit' }, { event: 'message.new', addressing: ['direct'] }, { event: 'message.new', addressing: ['direct', 'mention', 'reply'] },
    ];
    for (const match of direct) expect(problems({ 'm.e': event(match), 'm.run': personal }, { connectors, apps }), JSON.stringify(match)).toEqual([]);
    for (const match of [{ event: 'message.new', addressing: ['direct', 'mention', 'none', 'reply'] }, { event: 'message.new', addressing: ['mention', 'none'] }]) {
      const refused = problems({ 'm.e': event(match), 'm.run': personal }, { connectors, apps });
      expect(refused.map((p) => p.split(': ').slice(0, 2).join(': ')), JSON.stringify(match)).toEqual(['m.e: pachca.user', 'm.e: fetch', 'm.e: apps.crm.user', 'm.e: schedules.user']);
    }
  });

  test('личные права шага и вложенного задания видны у расписания от бота', () => {
    const batch: BuiltFunction = { ...task, returns: { type: 'null' }, steps: { send: { type: 'action', docs: 'Отправляет', args: {}, pachca: { user: ['chats:read'] } } } };
    const fix = 'бот её не запустит. Запускайте от сотрудника (schedules.user и as: "user") или перейдите в задании на права бота';
    const plan = (handler: string): BuiltFunction => ({ kind: 'mutation', docs: 'Планирует', schedules: { bot: [handler] } });
    expect(problems({ 'm.plan': plan('m.batch'), 'm.batch': batch })).toEqual([`m.plan: schedules.bot: m.batch, шаг send: работает с правами сотрудника (pachca.user), ${fix}`]);
    const outer: BuiltFunction = { ...task, calls: ['m.run'] };
    expect(problems({ 'm.plan': plan('m.outer'), 'm.outer': outer, 'm.run': personal })).toEqual([`m.plan: schedules.bot: m.outer → m.run: работает с правами сотрудника (pachca.user), ${fix}`]);
    // Право названо то, из-за которого отказ
    const sentry = { connectors: { sentry: { hosts: ['sentry.example.com'] } } };
    expect(problems({ 'm.plan': plan('m.load'), 'm.load': { ...task, fetch: ['sentry.example.com'] } }, sentry)).toEqual([`m.plan: schedules.bot: m.load: работает с правами сотрудника (коннектор sentry), ${fix}`]);
  });

  test('внутри задания новых запусков нет, а цикл ctx.job.call называется целиком', () => {
    expect(problems({ ...direct, 'm.batch': { ...task, calls: ['m.plan'] } })).toContain(
      'm.batch: calls: внутри job нельзя ставить новые запуски, а m.plan создаёт расписания. Продолжение это ctx.job.next, вложенное задание ctx.job.call',
    );
    const loop = { 'm.a': { ...task, calls: ['m.b'] }, 'm.b': { ...task, returns: { type: 'null' }, steps: { wait: { type: 'mutation', docs: 'Ждёт', args: {}, calls: ['m.a'] } } } };
    expect(problems(loop)).toEqual(['цикл ctx.job.call: m.a → m.b, шаг wait → m.a, задание ждёт само себя. Повтор работы это переход к своему шагу через ctx.job.next']);
    // Возврат к своему шагу через ctx.job.next не цикл вызовов
    expect(problems({ 'm.a': { ...task, returns: { type: 'null' }, steps: { again: { type: 'action', docs: 'Повторяет', args: {} } } } })).toEqual([]);
  });

  test('виджет и запрос только читают расписания', () => {
    const refusal = (kind: string) => [`m.f: schedules.bot: ${kind} только читает расписания, ему доступен list`];
    for (const kind of ['query', 'widget']) expect(problems({ 'm.f': { kind, docs: 'x', schedules: { list: true, bot: ['m.run'] } }, 'm.run': task }), kind).toEqual(refusal(kind));
  });

  test('неизвестное поле schedules и пустые steps', () => {
    expect(problems({ 'm.f': { kind: 'mutation', docs: 'x', schedules: { all: true } as BuiltFunction['schedules'] } })).toEqual(['m.f: schedules: поля all нет (есть list, user, bot)']);
    expect(problems({ 'm.f': { ...task, returns: { type: 'null' }, steps: {} } })).toEqual(['m.f: steps пуст: уберите поле или опишите шаги']);
  });
});

test('условие на сообщения: addressing обязателен и не пуст, все сообщения перечисляют явно', () => {
  const event = (addressing?: string[]): BuiltFunction => ({ kind: 'pachcaEvent', docs: 'Сообщения', match: { event: 'message.new', ...(addressing && { addressing }) }, pachca: { bot: ['messages:create'] } });
  const refusal = ['m.on: match.addressing обязателен: перечислите, какие сообщения получает обработчик. Все сообщения это ["direct", "mention", "none", "reply"]'];
  expect(problems({ 'm.on': event() })).toEqual(refusal);
  expect(problems({ 'm.on': event([]) })).toEqual(refusal);
  expect(problems({ 'm.on': event(['direct', 'mention', 'none', 'reply']) })).toEqual([]);
});

test('cron из кода: имя задания, правило времени в UTC и исполнитель', () => {
  const run = { _name: 'm.run' } as FunctionRef<'job', {}, null, 'm.run'>;
  const { kind, ...spec } = cron({ name: 'Подборка', as: 'bot', handler: run, args: {}, cron: '15 9 * * *' });
  expect([kind, spec]).toEqual(['cron', { name: 'Подборка', as: 'bot', handler: 'm.run', args: {}, cron: '15 9 * * *' }]);
  expect(problems({ 'm.run': task }, { crons: { daily: spec } })).toEqual([]);
  expect(problems({ 'm.run': personal }, { crons: { daily: spec } })).toEqual([
    'crons.daily: m.run: работает с правами сотрудника (pachca.user), бот её не запустит. Перейдите в задании на права бота или создавайте личное расписание из действия сотрудника: ctx.schedules.create',
  ]);
  const bad: [Partial<typeof spec> & Record<string, unknown>, string][] = [
    [{ interval: 60_000 }, 'нужно ровно одно из interval (миллисекунды) и cron (пять полей в UTC)'],
    [{ cron: undefined }, 'нужно ровно одно из interval (миллисекунды) и cron (пять полей в UTC)'],
    [{ cron: undefined, interval: 0.5 }, 'interval: нужно целое число миллисекунд от 60000'],
    [{ timezone: 'Europe/Moscow' }, 'часового пояса у расписания нет, поля cron в UTC'],
    [{ name: ' ' }, 'нужен name, название правила'],
    [{ name: 'я'.repeat(251) }, 'name больше 500 байт'],
    [{ handler: 'm.none' }, 'handler: m.none не job, по времени запускаются только задания'],
  ];
  for (const [patch, problem] of bad) expect(problems({ 'm.run': task }, { crons: { daily: { ...spec, ...patch } as typeof spec } }), problem).toEqual([`crons.daily: ${problem}`]);
  expect(problems({ 'm.run': task }, { crons: { daily: { ...spec, cron: '61 9 * * *' } } })).toEqual([`crons.daily: cron: ${cronProblem('61 9 * * *')}`]);
});

test('cron из кода: аргументы по схеме задания и в пределах размера', () => {
  const args = { type: 'object' as const, properties: { text: { type: 'string' as const }, page: { type: 'integer' as const, minimum: 1 } }, required: ['text'], additionalProperties: false };
  const check = (value: unknown, limits = DEFAULT_LIMITS) =>
    artifactProblems({ db: true, functions: { 'm.run': { ...task, args } }, crons: { daily: { name: 'Подборка', as: 'bot', handler: 'm.run', args: value as Record<string, unknown>, interval: 60_000 } } }, [], limits).map((p) => problemText(p));
  expect(check({ text: 'а', page: undefined })).toEqual([]);
  const schema = 'Аргументы сверяются с args задания m.run';
  expect(check({})).toEqual([`crons.daily: args.text: нет обязательного поля. ${schema}`]);
  expect(check({ text: 1 })).toEqual([`crons.daily: args.text: ожидается string, получено number. ${schema}`]);
  expect(check({ text: 'а', page: 0 })).toEqual([`crons.daily: args.page: ожидается целое число от 1. ${schema}`]);
  expect(check({ text: 'а', more: 1 })).toEqual([`crons.daily: args.more: лишнее поле. ${schema}`]);
  // Кириллица в UTF-8 это два байта: {"text":""} занимает 11 байт
  const limits = { ...DEFAULT_LIMITS, args_bytes: 1024 };
  expect(check({ text: 'я'.repeat(506) + 'x' }, limits)).toEqual([]);
  expect(check({ text: 'я'.repeat(507) }, limits)).toEqual(['crons.daily: args: 1025 байт JSON в UTF-8, а предел 1 КБ (1024 байт)']);
});

test('права подключения, права функции и имя переданного бота', () => {
  const quiz = bot({ name: 'quiz', scopes: ['chats:read'] });
  const def: BuiltFunction = { ...task, pachca: { as: { quiz: ['chats:read'] } } };
  expect(problems({ 'm.run': def }, { bots: { quiz } })).toEqual([]);
  expect(problems({ 'm.run': def }, { bots: { quiz: { scopes: ['messages:create'] } } }).join()).toContain('pachca.as.quiz: chats:read нет в scopes этого бота');
  const transport = {} as PachcaTransport;
  const as = vi.fn(() => transport);
  const ctx = declaredCtx('m.run', def as Parameters<typeof declaredCtx>[1], { pachca: { bot: transport, user: transport, as } });
  const pachca = ctx.pachca as { as(bot: { name: string }): unknown };
  pachca.as(quiz);
  expect(as).toHaveBeenCalledWith('quiz');
  expect(() => pachca.as({ name: 'other' })).toThrow(/other/);
  expect(as).toHaveBeenCalledTimes(1);
});

describe('ctx.schedules в сборке', () => {
  const raw = () => Object.fromEntries(['create', 'update', 'list', 'get', 'pause', 'resume', 'cancel'].map((m) => [m, vi.fn((..._: unknown[]) => m as unknown)]));
  type Schedules = Record<string, (...args: any[]) => unknown>;
  const schedules = (def: Record<string, unknown>, s = raw()) => declaredCtx('m.f', def as Parameters<typeof declaredCtx>[1], { schedules: s }).schedules as Schedules | undefined;
  const input = { name: 'Загрузка', as: 'bot', args: { page: 1 }, delay: 0 };

  test('платформе уходит имя задания, проверенное один раз', async () => {
    const s = raw();
    const ctx = schedules({ kind: 'mutation', schedules: { bot: ['m.step'] } }, s)!;
    let reads = 0;
    const handler = { get _name() { return reads++ ? 'm.other' : 'm.step'; } };
    expect(await ctx.create!({ ...input, handler })).toMatchObject({value:'create'});
    expect(s.create).toHaveBeenCalledWith({ ...input, handler: 'm.step' }, undefined);
    ctx.update!('s-1', { ...input, handler: 'm.step', delay: 5000 });
    expect(s.update).toHaveBeenCalledWith('s-1', { ...input, handler: 'm.step', delay: 5000 });
    for (const method of ['pause', 'resume', 'cancel']) {
      expect(await ctx[method]!('s-1')).toMatchObject({value: method});
      expect(s[method]).toHaveBeenCalledWith('s-1');
    }
  });

  test('необъявленное задание, исполнитель и чтение: undeclared с готовой строкой объявления', () => {
    const s = raw();
    const ctx = schedules({ kind: 'action', schedules: { bot: ['m.step'] } }, s)!;
    const refused = (run: () => unknown) => {
      try {
        return run();
      } catch (e) {
        return [(e as { code?: string }).code, (e as Error).message];
      }
    };
    expect(refused(() => ctx.create!({ ...input, handler: 'm.plan' }))).toEqual(['platform_undeclared', 'm.f: задания m.plan от бота нет в объявлении функции, добавьте schedules: { bot: [internal.m.plan] }']);
    expect(refused(() => ctx.update!('s-1', { ...input, as: 'user', handler: 'm.step' }))).toEqual([
      'platform_undeclared', 'm.f: задания m.step от сотрудника нет в объявлении функции, добавьте schedules: { user: [internal.m.step] }',
    ]);
    expect(refused(() => ctx.list!())).toEqual(['platform_undeclared', 'm.f: чтения расписаний нет в объявлении функции, добавьте schedules: { list: true }']);
    expect(refused(() => ctx.get!('s-1', { _name: 'm.step' }))).toEqual(['platform_undeclared', 'm.f: чтения расписаний нет в объявлении функции, добавьте schedules: { list: true }']);
    for (const method of ['create', 'update', 'list', 'get']) expect(s[method], method).not.toHaveBeenCalled();
  });

  test('чтение есть у запроса и виджета с list, без него ctx.schedules нет', () => {
    for (const kind of ['query', 'widget']) {
      expect(Object.keys(schedules({ kind, schedules: { list: true } })!), kind).toEqual(['list', 'get']);
      expect(schedules({ kind }), kind).toBeUndefined();
    }
  });

  test('get: id и имя задания из ссылки, без ссылки только id', async () => {
    const s = raw();
    const ctx = schedules({ kind: 'query', schedules: { list: true } }, s)!;
    expect(await ctx.get!('s-1', { _name: 'm.step' })).toMatchObject({value:'get'});
    ctx.get!('s-1');
    expect(s.get!.mock.calls).toEqual([['s-1', 'm.step'], ['s-1', undefined]]);
  });
});

test('withDeclarations: ссылки в calls и schedules становятся именами у функции и у каждого шага', async () => {
  const ref = (name: string) => ({ _name: name });
  const s = { create: vi.fn() };
  const mutation = withDeclarations('m.plan', { kind: 'mutation', schedules: { user: [ref('m.run')], bot: ['m.step'] }, handler: (ctx: any) => ctx.schedules.create({ as: 'user', handler: ref('m.run') }) });
  expect(mutation.schedules).toEqual({ user: ['m.run'], bot: ['m.step'] });
  await mutation.handler({ schedules: s }, {});
  expect(s.create).toHaveBeenCalledWith({ as: 'user', handler: 'm.run' }, undefined);
  const job = withDeclarations('m.run', {
    kind: 'job', type: 'action', calls: [ref('m.get')], handler: () => null,
    steps: { save: { type: 'mutation', calls: [ref('m.step')], db: { write: ['notes'] }, handler: (ctx: any) => ok(Object.keys(ctx).sort()) } },
  }) as unknown as { calls: string[]; steps: Record<string, { calls: string[]; handler: (ctx: object, args: object) => unknown }> };
  expect([job.calls, job.steps.save!.calls]).toEqual([['m.get'], ['m.step']]);
  // У шага свои права, входа они не касаются
  expect(await job.steps.save!.handler({ db: { insert: vi.fn() }, runQuery: vi.fn(), fetch: vi.fn(), job: {}, schedules: raw() }, {})).toEqual({ok:true,value:['actor', 'app', 'db', 'job', 'schedules']});
});
const raw = () => ({ pause: vi.fn(), cancel: vi.fn() });
