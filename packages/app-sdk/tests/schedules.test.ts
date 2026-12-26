// Расписания и исполнитель: кто создаёт правила, чьими правами работает задание, что доходит до платформы.
import { describe, expect, test, vi } from 'vitest';
import { artifactProblems, type BuiltApp, type BuiltFunction } from '../src/app.ts';
import { declaredCtx, withDeclarations, type PachcaTransport } from '../src/client.ts';
import { bot } from '../src/rights.ts';
import { cron, type FunctionRef } from '../src/server.ts';

const task: BuiltFunction = { kind: 'job', type: 'action', docs: 'Обрабатывает данные' };
const personal: BuiltFunction = { ...task, docs: 'Читает чаты сотрудника', pachca: { user: ['chats:read'] } };
const problems = (functions: Record<string, BuiltFunction>, rest: Partial<BuiltApp> = {}) => artifactProblems({ db: true, functions, ...rest }, ['_scheduled']);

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
    const watch: BuiltFunction = { kind: 'pachcaEvent', docs: 'Сообщения', match: { event: 'message.new' }, calls: ['m.plan'] };
    const hook: BuiltFunction = { kind: 'webhook', docs: 'Заказы', webhook: { allow: ['10.0.0.1'] }, calls: ['m.plan'] };
    for (const [name, fn] of Object.entries({ 'm.watch': watch, 'm.hook': hook })) {
      const refusal = [`${name}: m.plan: личное расписание (schedules.user) создают только при прямом обращении сотрудника`];
      expect(problems({ ...direct, [name]: fn })).toEqual(refusal);
      expect(problems({ [name]: fn, ...direct })).toEqual(refusal);
    }
  });

  test('личные права шага и вложенного задания видны у расписания от бота', () => {
    const batch: BuiltFunction = { ...task, returns: { type: 'null' }, steps: { send: { type: 'action', docs: 'Отправляет', args: {}, pachca: { user: ['chats:read'] } } } };
    const plan = (handler: string): BuiltFunction => ({ kind: 'mutation', docs: 'Планирует', schedules: { bot: [handler] } });
    expect(problems({ 'm.plan': plan('m.batch'), 'm.batch': batch })).toEqual(['m.plan: schedules.bot: m.batch: работает с правами сотрудника, бот её не запустит']);
    const outer: BuiltFunction = { ...task, calls: ['m.run'] };
    expect(problems({ 'm.plan': plan('m.outer'), 'm.outer': outer, 'm.run': personal })).toEqual(['m.plan: schedules.bot: m.outer → m.run: работает с правами сотрудника, бот её не запустит']);
  });

  test('внутри задания новых запусков нет, а цикл ctx.job.call называется целиком', () => {
    expect(problems({ ...direct, 'm.batch': { ...task, calls: ['m.plan'] } })).toContain(
      'm.batch: calls: внутри job нельзя ставить новые запуски, а m.plan создаёт расписания. Продолжение это ctx.job.next, вложенное задание ctx.job.call',
    );
    const loop = { 'm.a': { ...task, calls: ['m.b'] }, 'm.b': { ...task, returns: { type: 'null' }, steps: { wait: { type: 'mutation', docs: 'Ждёт', args: {}, calls: ['m.a'] } } } };
    expect(problems(loop)).toEqual(['цикл ctx.job.call: m.a → m.b → m.a, задание ждёт само себя']);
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

test('cron из кода: имя задания, правило времени в UTC и исполнитель', () => {
  const run = { _name: 'm.run' } as FunctionRef<'job', {}, null, 'm.run'>;
  const { kind, ...spec } = cron({ name: 'Подборка', as: 'bot', handler: run, args: {}, cron: '15 9 * * *' });
  expect([kind, spec]).toEqual(['cron', { name: 'Подборка', as: 'bot', handler: 'm.run', args: {}, cron: '15 9 * * *' }]);
  expect(problems({ 'm.run': task }, { crons: { daily: spec } })).toEqual([]);
  expect(problems({ 'm.run': personal }, { crons: { daily: spec } })).toEqual(['crons.daily: m.run: работает с правами сотрудника, бот её не запустит']);
  const time = 'crons.daily: нужен interval в миллисекундах или cron из пяти полей в UTC';
  for (const bad of [{ ...spec, interval: 60_000 }, { ...spec, cron: '15 9 * *' }, { ...spec, cron: undefined }, { ...spec, cron: undefined, interval: 0.5 }, { ...spec, timezone: 'Europe/Moscow' }]) {
    expect(problems({ 'm.run': task }, { crons: { daily: bad } }), JSON.stringify(bad)).toEqual([time]);
  }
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
  const raw = () => Object.fromEntries(['create', 'update', 'list', 'pause', 'resume', 'cancel'].map((m) => [m, vi.fn((..._: unknown[]) => m as unknown)]));
  type Schedules = Record<string, (...args: any[]) => unknown>;
  const schedules = (def: Record<string, unknown>, s = raw()) => declaredCtx('m.f', def as Parameters<typeof declaredCtx>[1], { schedules: s }).schedules as Schedules | undefined;
  const input = { name: 'Загрузка', as: 'bot', args: { page: 1 }, delay: 0 };

  test('платформе уходит имя задания, проверенное один раз', () => {
    const s = raw();
    const ctx = schedules({ kind: 'mutation', schedules: { bot: ['m.step'] } }, s)!;
    let reads = 0;
    const handler = { get _name() { return reads++ ? 'm.other' : 'm.step'; } };
    expect(ctx.create!({ ...input, handler })).toBe('create');
    expect(s.create).toHaveBeenCalledWith({ ...input, handler: 'm.step' });
    ctx.update!('s-1', { ...input, handler: 'm.step', delay: 5000 });
    expect(s.update).toHaveBeenCalledWith('s-1', { ...input, handler: 'm.step', delay: 5000 });
    for (const method of ['pause', 'resume', 'cancel']) {
      expect(ctx[method]!('s-1')).toBe(method);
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
    expect(refused(() => ctx.create!({ ...input, handler: 'm.plan' }))).toEqual(['undeclared', 'm.f: задания m.plan от бота нет в объявлении функции, добавьте schedules: { bot: [internal.m.plan] }']);
    expect(refused(() => ctx.update!('s-1', { ...input, as: 'user', handler: 'm.step' }))).toEqual([
      'undeclared', 'm.f: задания m.step от сотрудника нет в объявлении функции, добавьте schedules: { user: [internal.m.step] }',
    ]);
    expect(refused(() => ctx.list!())).toEqual(['undeclared', 'm.f: чтения расписаний нет в объявлении функции, добавьте schedules: { list: true }']);
    for (const method of ['create', 'update', 'list']) expect(s[method], method).not.toHaveBeenCalled();
  });

  test('чтение есть у запроса и виджета с list, без него ctx.schedules нет', () => {
    for (const kind of ['query', 'widget']) {
      expect(Object.keys(schedules({ kind, schedules: { list: true } })!), kind).toEqual(['list']);
      expect(schedules({ kind }), kind).toBeUndefined();
    }
  });
});

test('withDeclarations: ссылки в calls и schedules становятся именами у функции и у каждого шага', async () => {
  const ref = (name: string) => ({ _name: name });
  const s = { create: vi.fn() };
  const mutation = withDeclarations('m.plan', { kind: 'mutation', schedules: { user: [ref('m.run')], bot: ['m.step'] }, handler: (ctx: any) => ctx.schedules.create({ as: 'user', handler: ref('m.run') }) });
  expect(mutation.schedules).toEqual({ user: ['m.run'], bot: ['m.step'] });
  await mutation.handler({ schedules: s }, {});
  expect(s.create).toHaveBeenCalledWith({ as: 'user', handler: 'm.run' });
  const job = withDeclarations('m.run', {
    kind: 'job', type: 'action', calls: [ref('m.get')], handler: () => null,
    steps: { save: { type: 'mutation', calls: [ref('m.step')], db: { write: ['notes'] }, handler: (ctx: any) => Object.keys(ctx).sort() } },
  }) as unknown as { calls: string[]; steps: Record<string, { calls: string[]; handler: (ctx: object, args: object) => unknown }> };
  expect([job.calls, job.steps.save!.calls]).toEqual([['m.get'], ['m.step']]);
  // У шага свои права, входа они не касаются
  expect(await job.steps.save!.handler({ db: { insert: vi.fn() }, runQuery: vi.fn(), fetch: vi.fn(), job: {}, schedules: raw() }, {})).toEqual(['actor', 'app', 'db', 'job', 'schedules']);
});
const raw = () => ({ pause: vi.fn(), cancel: vi.fn() });
