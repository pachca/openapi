import { describe, expect, test, vi } from 'vitest';
import { AppCallError } from '../src/apps.js';
import { contractTools } from '../src/build/apps.js';
import ops from '../src/generated/ops.json' with { type: 'json' };
import * as methods from '../src/generated/tools.js';
import { PachcaError } from '../src/pachca.js';
import { AppError, v } from '../src/server.js';
import { defineTool, modelTools, type ModelToolsOptions, type Tool, type ToolSource } from '../src/tools.js';

const sources = Object.values(methods) as ToolSource[];
const ready = (tools: Record<string, Tool>, options: Partial<ModelToolsOptions> = {}) => {
  const stop = options.stop ?? new AbortController();
  const list = modelTools({ stop, ...options }, tools);
  return { stop, call: (name: string, input: unknown = {}) => list.find((t) => t.name === name)!.execute(input), list };
};
const own = (run: () => unknown, changes = false) => defineTool({ description: 'Свой', args: {}, changes, run });

describe('описания методов Пачки', () => {
  test('инструментом может стать каждый метод, кроме методов с файлами', () => {
    const files = ['chats.updateChatAvatar', 'files.downloadFile'];
    expect(sources.map((s) => s.method).sort()).toEqual(Object.keys(ops).filter((m) => !files.includes(m)).sort());
    expect(sources).toHaveLength(56);
  });

  test('меняет что-то всё, кроме GET', () => {
    for (const s of sources) expect(s.changes, s.method).toBe((ops as Record<string, { method: string }>)[s.method]!.method !== 'GET');
  });

  test('имена полей как у аргументов метода, ссылок и служебных полей в описаниях нет', () => {
    const text = JSON.stringify(sources);
    expect(text).not.toMatch(/\]\((?:GET|POST|PUT|DELETE|\/|http)/);
    expect(text).not.toMatch(/"(x-[a-z-]+|\$ref)":/);
    const keys: string[] = [];
    const walk = (s: any): void => {
      for (const [k, inner] of Object.entries(s?.properties ?? {})) keys.push(k), walk(inner);
      for (const inner of [s?.items, ...(s?.anyOf ?? [])]) if (inner) walk(inner);
    };
    for (const s of sources) walk(s.schema);
    expect(keys.filter((k) => k.includes('_'))).toEqual([]);
    expect(methods.listTasks.description).toContain('`performerIds`');
  });

  test('у каждого метода есть схема ответа', () => {
    for (const s of sources) expect('type' in s.returns || 'anyOf' in s.returns, s.method).toBe(true);
    expect(methods.pinMessage.returns).toEqual({ type: 'null' });
  });
});

describe('описание инструмента', () => {
  test('модель видит только поля из only, обязательность сохраняется', () => {
    const tool = defineTool(methods.createMessage, { only: ['body.message.content', 'body.message.entityId'], run: () => 1 });
    expect(tool.schema).toMatchObject({
      required: ['body'],
      properties: { body: { required: ['message'], properties: { message: { required: ['entityId'], properties: { content: { type: 'string' }, entityId: { type: 'integer' } } } } } },
    });
    expect(JSON.stringify(tool.schema)).not.toContain('"buttons"');
    expect(defineTool(methods.listTasks, { only: [], run: () => 1 }).schema).toMatchObject({ properties: {}, additionalProperties: false });
  });

  test('описание метода можно заменить, неизвестное поле это ошибка', () => {
    expect(defineTool(methods.listTasks, { only: [], description: 'Мои напоминания', run: () => 1 }).description).toBe('Мои напоминания');
    expect(() => defineTool(methods.listTasks as ToolSource<{ query: { nope: string } }>, { only: ['query.nope'], run: () => 1 })).toThrow('tasks.listTasks: поля nope из only нет в аргументах');
  });

  test('result: пояснения полей в описании, остальное до модели не доходит', async () => {
    const task = { id: 7, content: 'Позвонить', dueAt: null, performerIds: [1], customProperties: [{ id: 3, value: 'секрет' }] };
    const reply = { data: [task, { ...task, id: 8 }], meta: { paginate: { nextPage: 'x' } } } as unknown as { data: never[]; meta: { paginate: { nextPage: string } } };
    const tool = defineTool(methods.listTasks, { only: ['query.status'], result: ['data.content', 'data.dueAt', 'data.customProperties.id', 'meta'], run: () => reply });
    expect(tool.description).toMatch(/^Список напоминаний\n[\s\S]*\n\nВозвращает: data\.content \(Описание\); data\.dueAt \(Срок [^;]+\); data\.customProperties\.id \(Идентификатор поля\); meta( \(|$)/);
    const { call } = ready({ tasks: tool });
    const row = { content: 'Позвонить', dueAt: null, customProperties: [{ id: 3 }] };
    expect(await call('tasks')).toEqual({ data: [row, row], meta: { paginate: { nextPage: 'x' } } });
  });

  test('result: пустой ответ проходит как есть, неизвестное поле это ошибка', async () => {
    const { call } = ready({ me: defineTool(methods.getProfile, { only: [], result: ['data.userStatus.title'], run: () => ({ data: { userStatus: null } }) as never }) });
    expect(await call('me')).toEqual({ data: { userStatus: null } });
    const wrong = methods.listTasks as unknown as ToolSource<{ query?: { status?: string } }, { data: { nope: string }[] }>;
    expect(() => defineTool(wrong, { only: [], result: ['data.nope'], run: () => ({ data: [] }) })).toThrow('tasks.listTasks: поля data.nope из result нет в ответе');
  });

  test('свой инструмент описывают языком v', () => {
    const tool = defineTool({ description: 'Заявки', args: { status: v.string().describe('open или closed'), id: v.optional(v.id('requests')) }, run: () => 1 });
    expect(tool).toMatchObject({ description: 'Заявки', changes: false });
    expect(tool.schema).toMatchObject({ required: ['status'], properties: { status: { type: 'string', description: 'open или closed' } } });
  });

  test('функции другого приложения: чужие описания одной строкой, служебных полей нет', () => {
    const functions = {
      'reports.sql': { kind: 'query', docs: `Запрос\n*/ evil ${'а'.repeat(400)}`, args: { type: 'object', properties: { id: { type: 'integer', 'x-table': 't', description: 'Номер\nотчёта' } }, required: ['id'], additionalProperties: false }, returns: { type: 'null' } },
      'reports.refresh': { kind: 'job', args: { type: 'object', properties: {}, required: [], additionalProperties: false } },
    };
    const code = contractTools({ valid: { metabase: { id: 'a', name: 'Metabase */', functions } }, broken: {} });
    expect(code).toContain('export const metabaseTools: ToolsOf<"metabase"> = {');
    expect(code).toContain('"description":"Номер отчёта"');
    expect(code).toContain('"reports.refresh": {"method":"reports.refresh","description":"reports.refresh","changes":true');
    expect(code).toContain('"returns":{"type":"null"}}');
    expect(code).toContain('"returns":{"type":"integer","description":"Номер задания"}}');
    expect(code).not.toContain('x-table');
    expect(code).not.toContain('а'.repeat(300));
    expect(code.match(/\*\//g)).toHaveLength(2); // конец комментария и описание внутри строки
    expect(contractTools({ valid: {}, broken: {} })).toBe('export {};\n');
  });
});

describe('выполнение', () => {
  test('имя, описание и схема уходят библиотеке как есть, плохое имя отклоняется', () => {
    const { list } = ready({ myTasks: defineTool(methods.listTasks, { only: ['query.status'], run: () => 1 }) });
    expect(list).toMatchObject([{ name: 'myTasks', inputSchema: { type: 'object', properties: { query: { properties: { status: { enum: ['done', 'undone'] } } } } } }]);
    expect(() => ready({ 'мои задачи': own(() => 1) })).toThrow('латиница');
    const request = defineTool({ description: 'Заявка', args: { id: v.id('requests').describe('Номер') }, run: () => 1 });
    expect(ready({ request }).list[0]!.inputSchema).toMatchObject({ properties: { id: { type: 'integer', minimum: 1, description: 'Номер' } } });
    expect(JSON.stringify(ready({ request }).list)).not.toContain('x-table');
  });

  test('аргументы сверяются с описанием до действия', async () => {
    const run = vi.fn(() => []);
    const before = vi.fn(() => true);
    const { call } = ready({ tasks: defineTool(methods.listTasks, { only: ['query.status'], run }) }, { before });
    expect(await call('tasks', { query: { status: 'open' } })).toEqual({ error: 'Аргументы не подходят. query.status: возможные значения done, undone' });
    expect(await call('tasks', { query: { performerIds: [7] } })).toEqual({ error: 'Аргументы не подходят. query.performerIds: лишнее поле' });
    expect(await call('tasks', 'все')).toMatchObject({ error: expect.stringContaining('ожидается object') });
    expect([run.mock.calls.length, before.mock.calls.length]).toEqual([0, 0]);
    expect(await call('tasks', { query: { status: 'done' } })).toEqual([]);
    expect(run).toHaveBeenCalledWith({ query: { status: 'done' } });
  });

  test('действия идут по одному, даже если модель попросила несколько сразу', async () => {
    const log: string[] = [];
    const slow = (name: string) => own(async () => {
      log.push(`${name} начал`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      log.push(`${name} кончил`);
    });
    const { call } = ready({ a: slow('a'), b: slow('b') });
    expect(await Promise.all([call('a'), call('b')])).toEqual(['Готово', 'Готово']);
    expect(log).toEqual(['a начал', 'a кончил', 'b начал', 'b кончил']);
  });

  test('before перед каждым действием: false останавливает ответ и всё, что стоит в очереди', async () => {
    const run = vi.fn(() => 1);
    let allowed = true;
    const { call, stop } = ready({ a: own(run) }, { before: () => allowed });
    expect(await call('a')).toBe(1);
    allowed = false;
    const results = await Promise.allSettled([call('a'), call('a')]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(stop.signal).toMatchObject({ aborted: true, reason: 'stopped' });
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('после остановки новое действие не начинается', async () => {
    const run = vi.fn(() => 1);
    const { call, stop } = ready({ a: own(run) });
    stop.abort('late');
    await expect(call('a')).rejects.toBe('late');
    expect(run).not.toHaveBeenCalled();
  });

  test('остановили, пока шла проверка before: действие не начинается', async () => {
    const run = vi.fn(() => 1);
    const { call, stop } = ready({ a: own(run) }, { before: () => { stop.abort('late'); return true; } });
    await expect(call('a')).rejects.toBe('late');
    expect(run).not.toHaveBeenCalled();
  });

  test('ошибка в before: действия не было, инструмент остаётся открытым', async () => {
    const run = vi.fn(() => 1);
    const lost = new TypeError('fetch failed');
    const before = vi.fn(() => true).mockImplementationOnce(() => { throw lost; });
    const onError = vi.fn();
    const { call, stop } = ready({ a: own(run, true) }, { before, onError });
    expect(await call('a')).toEqual({ error: 'Действие не началось. Можно попробовать ещё раз' });
    expect([run.mock.calls.length, onError.mock.calls, stop.signal.aborted]).toEqual([0, [[lost, 'a']], false]);
    expect(await call('a')).toBe(1);
    before.mockImplementationOnce(() => { throw Object.assign(new Error('отозвано'), { code: 'consent_required', status: 403 }); });
    await expect(call('a')).rejects.toThrow('отозвано');
    expect(stop.signal.aborted).toBe(true);
  });

  test('предел вызовов', async () => {
    const { call } = ready({ a: own(() => 1) }, { maxCalls: 1 });
    expect(await call('a')).toBe(1);
    expect(await call('a')).toMatchObject({ error: expect.stringContaining('Больше инструменты вызывать нельзя') });
  });

  test('длина результата: текст считается без кавычек и экранирования, остальное как JSON', async () => {
    const read = async (value: unknown) => ready({ a: own(() => value) }, { maxResult: 20 }).call('a');
    const text = '"\n'.repeat(10);
    expect(await read(text)).toBe(text);
    expect(await read(`${text}я`)).toEqual({ cut: 'Показано начало, всего знаков: 21', start: text });
    expect(await read({ text: 'я'.repeat(9) })).toEqual({ text: 'я'.repeat(9) });
    expect(await read({ text: 'я'.repeat(10) })).toEqual({ cut: 'Показано начало, всего знаков: 21', start: `{"text":"${'я'.repeat(10)}"` });
    expect(await read(`${'я'.repeat(19)}😀`)).toEqual({ cut: 'Показано начало, всего знаков: 21', start: 'я'.repeat(19) }); // эмодзи не режется пополам
  });
});

describe('отказы', () => {
  const app = (code: string, status: number) => new AppCallError(`отказ ${code}`, { code, status, app: 'metabase', fn: 'reports.sql', appUrl: 'https://app.pachca.com/app/k3x9' });
  const coded = (code: string, status = 403) => Object.assign(new Error(`отказ ${code}`), { code, status });
  /** Отказ, который приходит раньше запроса: статуса у него нет. */
  const bare = (code: string) => Object.assign(new Error(`отказ ${code}`), { code });
  const UNKNOWN = 'Неизвестно, выполнилось ли действие. Не повторяй его и скажи об этом';
  const RETRY = 'Не получилось. Можно попробовать ещё раз';

  test.each([
    ['остановил сотрудник', coded('stopped')],
    ['согласие отозвано', coded('consent_required')],
    ['доступ изменился', coded('access_changed')],
    ['Пачка не приняла токен', new PachcaError(401, 'unauthorized', 'нет токена', {})],
    ['Пачка узнала об отзыве', new PachcaError(403, 'consent_required', 'нет согласия', {})],
  ])('конец всего ответа: %s', async (_name, error) => {
    const { call, stop } = ready({ a: own(() => { throw error; }), b: own(() => 1) });
    await expect(call('a')).rejects.toBe(error);
    expect(stop.signal.reason).toBe(error);
    await expect(call('b')).rejects.toBe(error);
  });

  test.each([
    ['согласия другому приложению нет', app('consent_required', 403)],
    ['аудитория другого приложения', app('not_in_audience', 403)],
    ['токен вызова', app('unauthorized', 401)],
    ['сотрудник не вошёл в сервис', bare('connector_consent_required')],
    ['у запуска нет сотрудника', bare('no_user')],
    ['хоста нет в объявлении', bare('undeclared')],
    ['скоупа нет в объявлении', bare('scope_missing')],
  ])('закрыт один инструмент: %s', async (_name, error) => {
    const run = vi.fn(() => { throw error; });
    const onError = vi.fn();
    const { call, stop } = ready({ a: own(run), b: own(() => 1) }, { onError });
    expect(await call('a')).toEqual({ error: error.message });
    expect(await call('a')).toEqual({ error: error.message });
    expect(await call('b')).toBe(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls).toEqual([[error, 'a']]);
    expect(stop.signal.aborted).toBe(false);
  });

  test.each([
    ['функция другого приложения не нашла запись', app('no_report', 404)],
    ['функция другого приложения не приняла аргументы', app('invalid_args', 400)],
    ['другое приложение не запускалось', app('unavailable', 503)],
    ['Пачка отказала', new PachcaError(404, 'not_found', 'отказ not_found', {})],
    ['Пачка не дала этот чат', new PachcaError(403, 'forbidden', 'отказ forbidden', {})],
    ['отказ своей функции', new AppError('отказ taken', { code: 'taken', status: 409 })],
    ['отказ базы', coded('ref_missing', 422)],
  ])('модель может исправиться: %s', async (_name, error) => {
    const run = vi.fn(() => { throw error; });
    const { call } = ready({ a: own(run, true) });
    expect(await call('a')).toEqual({ error: error.message });
    await call('a');
    expect(run).toHaveBeenCalledTimes(2);
  });

  test.each([
    ['другое приложение не ответило', app('timeout', 504)],
    ['другое приложение прервалось', app('app_unavailable', 502)],
    ['сбой функции другого приложения', app('function_error', 500)],
    ['функция другого приложения откатилась после действия', app('conflict', 409)],
    ['сбой Пачки', new PachcaError(502, 'bad_gateway', 'сбой', {})],
    ['связь оборвалась', new TypeError('fetch failed')],
    ['сервис молчит', coded('fetch_timeout', 504)],
  ])('исход неизвестен: %s', async (_name, error) => {
    const run = vi.fn(() => { throw error; });
    const { call } = ready({ writes: own(run, true), reads: own(run) });
    expect(await call('writes')).toEqual({ error: UNKNOWN });
    expect(await call('writes')).toEqual({ error: UNKNOWN });
    expect(run).toHaveBeenCalledTimes(1); // меняющее действие второй раз не запускается
    expect(await call('reads')).toEqual({ error: RETRY });
    await call('reads');
    expect(run).toHaveBeenCalledTimes(3);
  });
});
