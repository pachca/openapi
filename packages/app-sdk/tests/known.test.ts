// Значения, известные до запуска: время, cron и размер аргументов в ctx.schedules и ctx.job. Остальное проверит платформа.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import { lintSources } from '../src/build/lint.ts';
import { DEFAULT_LIMITS } from '../src/limits.ts';

const root = fileURLToPath(new URL('./.known/', import.meta.url));
let n = 0;
afterAll(() => rmSync(root, { recursive: true, force: true }));

const HEAD = 'import { v } from "@pachca/app-sdk/server"; import { internal } from "../_generated/api"; import { job, mutation } from "../_generated/server";';
async function lint(code: string, limits = DEFAULT_LIMITS) {
  const dir = join(root, String(n++));
  mkdirSync(join(dir, 'server'), { recursive: true });
  writeFileSync(join(dir, 'server/m.ts'), `${HEAD}\n${code}`);
  const { problems, dynamic } = await lintSources(dir, ['server/m.ts'], limits);
  return { problems, dynamic };
}
/** Правило из мутации: поля времени и аргументы как в коде. */
const create = (fields: string, before = '') =>
  `${before}export const m = mutation({ docs: "x", schedules: { user: [internal.m.f] }, args: { at: v.number(), text: v.string() }, handler: async (ctx, args) => { await ctx.schedules.create({ name: "Напоминание", as: "user", handler: internal.m.f, ${fields} }); } });`;
const next = (args: string, options = '') =>
  `export const f = job({ docs: "x", type: "action", returns: v.null(), args: { text: v.string() }, handler: async (ctx, args) => ctx.job.next("save", ${args}${options ? `, ${options}` : ''}), steps: { save: { docs: "x", type: "mutation", args: {}, handler: async () => null } } });`;
const fine = { problems: [], dynamic: [] };

describe('ctx.schedules', () => {
  const ok: [string, string, string?][] = [
    ['сразу', 'delay: 0, args: {}'],
    ['через два года', 'delay: 2 * 365 * 24 * 60 * 60 * 1000, args: {}'],
    ['постоянная файла', 'interval: DAY * 7, args: { text: `Неделя ${7}` }', 'const DAY = 24 * 60 * 60 * 1000;\n'],
    ['прошедшая дата', 'at: 0, args: {}'],
    ['срок не раньше запуска', 'at: 1000, expiresAt: 1000, args: {}'],
    ['cron', 'cron: "0 9 * * 1-5", args: { list: [1, null, { deep: true }] }'],
  ];
  test.each(ok)('%s', async (_, fields, before) => {
    expect(await lint(create(fields, before))).toEqual(fine);
  });

  const bad: [string, string, RegExp][] = [
    ['отрицательная задержка', 'delay: -1, args: {}', /ctx\.schedules\.create: delay: нужно целое число миллисекунд от 0 до \d+$/],
    ['дробная задержка', 'delay: 1.5, args: {}', /delay: нужно целое число/],
    ['задержка с переполнением', 'delay: 8640000000000000, args: {}', /delay: нужно целое число/],
    ['нулевой период', 'interval: 0, args: {}', /interval: нужно целое число миллисекунд от 60000/],
    ['дата за пределом Date', 'at: 8640000000000001, args: {}', /at: нужен момент в миллисекундах от начала эпохи, целое число от 0 до 8640000000000000$/],
    ['срок раньше запуска', 'at: 2000, expiresAt: 1000, args: {}', /expiresAt раньше запуска \(at\)$/],
    ['cron с секундами', 'cron: "0 0 9 * * *", args: {}', /ctx\.schedules\.create: cron: /],
    ['cron с месяцем 13', 'cron: "0 9 1 13 *", args: {}', /cron: .*13/],
    ['пустое название', 'name: "", delay: 0, args: {}', /нужен name/],
  ];
  test.each(bad)('%s', async (_, fields, text) => {
    const code = fields.startsWith('name') ? create(fields).replace('name: "Напоминание", ', '') : create(fields);
    const { problems } = await lint(code);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^server\/m\.ts:2: /);
    expect(problems[0]).toMatch(text);
  });

  test('значения из кода проверит платформа', async () => {
    expect(await lint(create('at: args.at, args: {}'))).toEqual({ problems: [], dynamic: ['server/m.ts:2'] });
    expect(await lint(create('delay: 0, args: { text: args.text }'))).toEqual({ problems: [], dynamic: ['server/m.ts:2'] });
    // Имя занято ещё раз: какое из них видно, разбор не решает
    expect(await lint(create('delay: DAY, args: {}', 'const DAY = -1; function other(DAY: number) { return DAY; }\n'))).toEqual({ problems: [], dynamic: ['server/m.ts:3'] });
  });
});

describe('ctx.job', () => {
  test('размер аргументов в байтах UTF-8: кириллица занимает два', async () => {
    const limits = { ...DEFAULT_LIMITS, args_bytes: 2048 };
    // {"text":"…"} это 11 байт и текст
    expect(await lint(next(`{ text: "${'я'.repeat(1018)}x" }`), limits)).toEqual(fine);
    expect((await lint(next(`{ text: "${'я'.repeat(1019)}" }`), limits)).problems).toEqual(['server/m.ts:2: ctx.job.next: аргументы: 2049 байт JSON в UTF-8, а предел 2 КБ (2048 байт)']);
  });

  test('задержка не меньше срока всего запуска', async () => {
    expect(await lint(next('{}', '{ delay: 599_999 }'))).toEqual(fine);
    expect((await lint(next('{}', '{ delay: 10 * 60_000 }'))).problems).toEqual([
      'server/m.ts:2: ctx.job.next: delay 10 мин не меньше срока всего запуска, 10 мин: до работы дело не дойдёт. Долгое ожидание это расписание, ctx.schedules.create вне job',
    ]);
    expect((await lint(next('{}', '{ delay: -5 }'))).problems).toEqual(['server/m.ts:2: ctx.job.next: delay: нужно целое число миллисекунд от 0']);
  });

  test('у вложенного задания те же проверки, а переход с ним проверит платформа', async () => {
    const code = next('{ sum: ctx.job.call(internal.m.f, { text: "a" }, { delay: 0.5 }) }').replace('type: "action", returns', 'type: "action", calls: [internal.m.f], returns');
    expect(await lint(code)).toEqual({ problems: ['server/m.ts:2: ctx.job.call: delay: нужно целое число миллисекунд от 0'], dynamic: ['server/m.ts:2'] });
  });
});

test('http.fetch проверяет срок и размер тела в байтах без обёртки JSON', async () => {
  const request = (body: string, timeout: number) => next(`{ answer: ctx.job.call(http.fetch, { url: "https://api.example.com", body: "${body}", timeout: ${timeout} }) }`).replace('type: "action", returns', 'type: "action", fetch: ["api.example.com"], returns');
  const limits = { ...DEFAULT_LIMITS, fetch_request_bytes: 4, args_bytes: 4 };
  expect((await lint(request('аб', 1), limits)).problems).toEqual([]);
  expect((await lint(request('абв', 0), limits)).problems).toEqual([
    'server/m.ts:2: ctx.job.call: timeout: нужно целое число миллисекунд от 1',
    'server/m.ts:2: ctx.job.call: тело http.fetch: 6 байт в UTF-8, а предел 4 байт',
  ]);
});
