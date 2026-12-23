// Расписания: время по schedules.json (те же случаи проверяет платформа) и аргументы по схеме функции.
import { describe, expect, test } from 'vitest';
import dialect from '../contract/dialect.json' with { type: 'json' };
import errors from '../contract/errors.json' with { type: 'json' };
import schedules from '../contract/schedules.json' with { type: 'json' };
import { artifactProblems, scheduleArgsProblems, type BuiltApp, type BuiltSchedule } from '../src/app.ts';
import { cronProblem, everyMinutes, isTimezone, runsPerHour } from '../src/cron.ts';
import { v, type JsonSchema } from '../src/server.ts';
import { valueProblems } from '../src/values.ts';
import { same } from './contract.ts';

/** Сборка с одним расписанием функции `a.run`. */
const app = (s: Partial<BuiltSchedule>, args?: JsonSchema): BuiltApp => ({
  schedules: { morning: { docs: 'Сводка', run: 'a.run', args: {}, as: 'bot', ...s } },
  functions: { 'a.run': { kind: 'internalAction', docs: 'Пишет', ...(args ? { args } : {}) } },
});
const problems = (s: Partial<BuiltSchedule>) => artifactProblems(app(s), []);

describe('время расписаний (schedules.json)', () => {
  test.each(schedules.valid.cron.map((c) => [c.cron, c.perHour] as const))('cron принимается: %s', (cron, perHour) => {
    expect(problems({ cron, timezone: 'UTC' })).toEqual([]);
    expect(runsPerHour({ cron })).toBe(perHour);
  });
  test.each(schedules.invalid.cron.filter(Boolean))('cron отклоняется: %s', (cron) => {
    expect(problems({ cron, timezone: 'UTC' })).toEqual([`расписание morning: cron: ${cronProblem(cron)}`]);
  });
  test('пустой cron отклоняется', () => {
    expect(cronProblem('')).toContain('нужно пять полей');
    expect(problems({ cron: '', timezone: 'UTC' })).toEqual(['расписание morning: нужно одно из двух: cron с timezone или every']);
  });
  test('cron длиннее 100 символов отклоняется', () => {
    const minutes = (n: number) => Array.from({ length: n }, () => '5').join(',');
    expect(cronProblem(`${minutes(46)} * * * *`)).toBeNull();
    expect(cronProblem(`${minutes(47)} * * * *`)).toBe('выражение длиннее 100 символов');
  });
  test('причина называет поле', () => {
    expect(cronProblem('0 25 * * *')).toMatch(/^час «25»: нужны числа от 0 до 23/);
    expect(cronProblem('0 9 * * MON')).toMatch(/^день недели «MON»/);
    expect(cronProblem('0 9 1 * 1')).toContain('объявите два расписания, а если нужны оба условия сразу');
  });
  test('часовые пояса', () => {
    for (const zone of schedules.valid.timezone) expect(isTimezone(zone), zone).toBe(true);
    // Europe/MOSCOW в общую фикстуру не положить: на диске без учёта регистра платформа его находит
    for (const zone of [...schedules.invalid.timezone, 'Europe/MOSCOW']) expect(isTimezone(zone), zone).toBe(false);
    for (const zone of ['Asia/Kolkata', 'US/Pacific']) expect(isTimezone(zone), zone).toBe(true); // Intl возвращает для них другое название
  });
  test('интервалы', () => {
    for (const { every, perHour } of schedules.valid.every) {
      expect(problems({ every }), String(every)).toEqual([]);
      expect(runsPerHour({ every }), String(every)).toBe(perHour);
    }
    for (const every of [...schedules.invalid.every, 1.5, NaN]) expect(problems({ every }), String(every)).toEqual(['расписание morning: every: целое число минут от 1 до 527040']);
  });
  test('every из кода в минутах: ровно одно из minutes и hours', () => {
    expect(everyMinutes({ minutes: 15 })).toBe(15);
    expect(everyMinutes({ hours: 2 })).toBe(120);
    for (const every of [{}, { minutes: 1, hours: 1 }, { days: 1 }, { minutes: 1, days: 1 }, { minutes: '5' }, null, 15]) expect(everyMinutes(every), JSON.stringify(every)).toBeNaN();
  });
});

test('600 запусков в час у всех расписаний вместе проходят, 601 нет', () => {
  const minutely = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`fast${i}`, { docs: 'Часто', run: 'a.run', args: {}, as: 'bot', every: 1 }]));
  const base = app({ every: 60 });
  expect(artifactProblems({ ...base, schedules: minutely(10) }, [])).toEqual([]);
  expect(artifactProblems({ ...base, schedules: { ...minutely(10), ...base.schedules } }, [])).toEqual(['расписания из кода запускаются чаще 600 раз в час']);
});

describe('аргументы расписания', () => {
  // Значения к каждой схеме диалекта: подходящие и нет
  const cases: Record<string, [unknown[], unknown[]]> = {
    'string()': [['', 'x'], [1, null, {}]],
    'number()': [[0, -1.5], ['1', null, NaN]],
    'boolean()': [[false], [0, 'true']],
    'file()': [['0b8f0c0e-7f2f-4d53-9d0b-0a4c1b1c2d3e'], ['x', 1]],
    'id("tasks")': [[1], [0, -1, 1.5, '1']],
    'ref("tasks")': [[7], [0, '7']],
    'optional(string())': [['x'], [1]],
    'array(id("tasks"))': [[[], [1, 2]], [1, ['1'], [1, 0]]],
    'object({ text: string(), note: optional(string()) })': [[{ text: 'x' }, { text: 'x', note: 'y' }], [{}, { text: 1 }, { text: 'x', extra: 1 }, [], null]],
    'object({})': [[{}], [{ a: 1 }, [], 'x']],
    'null()': [[null], [0, '']],
    'union(string(), null())': [['x', null], [1]],
    'array(union(id("tasks"), object({})))': [[[1, {}]], [['x'], [{ a: 1 }]]],
  };
  test('схемы dialect.json: подходит и не подходит', () => {
    same('dialect.json', 'случаи на каждую схему', Object.keys(cases), dialect.values.map((d) => d.v));
    for (const d of dialect.values) {
      const [fit, unfit] = cases[d.v]!;
      for (const value of fit) expect(valueProblems(d.schema as JsonSchema, value), `${d.v}: ${JSON.stringify(value)}`).toEqual([]);
      for (const value of unfit) expect(valueProblems(d.schema as JsonSchema, value).length, `${d.v}: ${JSON.stringify(value)}`).toBeGreaterThan(0);
    }
  });

  const schema = v.object({ chatId: v.number(), list: v.optional(v.array(v.object({ id: v.id('tasks') }))), who: v.optional(v.union(v.string(), v.null())) }).schema;
  const argsProblems = (args: unknown) => scheduleArgsProblems(app({ every: 60, args }, schema));
  test('место и причина по схеме функции', () => {
    expect(argsProblems({ chatId: 198, list: [{ id: 1 }], who: null })).toEqual([]);
    expect(argsProblems({})).toEqual(['расписание morning: args: chatId: обязательное поле']);
    expect(argsProblems({ chatId: '198' })).toEqual(['расписание morning: args: chatId: ожидается number, получено string']);
    expect(argsProblems({ chatId: 1, chat: 2 })).toEqual(['расписание morning: args: chat: лишнее поле']);
    expect(argsProblems({ chatId: 1, list: [{ id: 0 }] })).toEqual(['расписание morning: args: list[0].id: ожидается id таблицы tasks, получено number']);
    expect(argsProblems({ chatId: 1, who: 5 })).toEqual(['расписание morning: args: who: ожидается string или null, получено number']);
  });
  test('не объект и функция, которой нет: отказывает только artifactProblems', () => {
    expect(argsProblems([1])).toEqual([]);
    expect(scheduleArgsProblems({ ...app({ every: 60 }), functions: {} })).toEqual([]);
    expect(problems({ every: 60, args: [1] })).toEqual(['расписание morning: args: нужен объект, для функции без аргументов {}']);
  });
  test('64 КБ в байтах UTF-8', () => {
    const args = (n: number) => ({ text: 'д'.repeat(n) });
    // {"text":""} это 11 байт, буква «д» два
    expect(problems({ every: 60, args: args((64 * 1024 - 11 - 1) / 2) })).toEqual([]);
    expect(problems({ every: 60, args: args((64 * 1024 - 11 + 1) / 2) })).toEqual(['расписание morning: args больше 64 КБ']);
  });
});

test('коды отказов расписаний (errors.json)', () => {
  const { _comment, ...codes } = errors.schedule;
  same('errors.json', 'schedule', codes, { bad_schedule: 400, schedule_exists: 409, schedule_in_code: 409, schedule_limit: 422, user_required: 403, consent_required: 403, disabled_by_user: 403 });
});
