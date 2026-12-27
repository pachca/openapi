import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { limitHints, limitsOf, resolveLimits, usedLimitsText } from '../src/build/limits.ts';
import { bytesText, DEFAULT_LIMITS, jsonBytes, LIMIT_FIELDS, timeText } from '../src/limits.ts';
import { limitSources } from './io.ts';

const contract = JSON.parse(readFileSync(new URL('../contract/limits.json', import.meta.url), 'utf8')) as { fields: string[]; sources: string[]; defaults: object };
const COMPANY = { ...DEFAULT_LIMITS, args_bytes: 64 << 10, fetch_response_bytes: 10 << 20, job_timeout_ms: 90_000 };
const PLATFORM = limitSources();
const OWN = limitSources('args_bytes', 'fetch_response_bytes', 'job_timeout_ms');

const dirs: string[] = [];
const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-app-limits-'));
  dirs.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

test('значения по умолчанию и поля те же, что в контракте с платформой', () => {
  expect(DEFAULT_LIMITS).toEqual(contract.defaults);
  expect([...LIMIT_FIELDS]).toEqual(contract.fields);
  for (const one of contract.sources) {
    const source = Object.fromEntries(contract.fields.map((f) => [f, one]));
    expect(limitsOf({ ...contract.defaults, source })).toEqual({ values: contract.defaults, source });
  }
});

test.each([
  ['нет ответа', undefined],
  ['не объект', [DEFAULT_LIMITS]],
  ['нет поля', { ...DEFAULT_LIMITS, job_depth: undefined, source: PLATFORM }],
  ['не число', { ...DEFAULT_LIMITS, args_bytes: '1048576', source: PLATFORM }],
  ['ноль', { ...DEFAULT_LIMITS, args_bytes: 0, source: PLATFORM }],
  ['неизвестный источник', { ...DEFAULT_LIMITS, source: { ...PLATFORM, job_depth: 'node' } }],
  ['источник не по полям', { ...DEFAULT_LIMITS, source: 'default' }],
])('лимитами не считается: %s', (_, answer) => expect(limitsOf(answer)).toBeUndefined());

test('размер считается в байтах UTF-8, единицы словами', () => {
  expect(jsonBytes({ text: 'Привет' })).toBe(23);
  expect([1 << 20, 64 << 10, 1_500_000, 900].map(bytesText)).toEqual(['1 МБ', '64 КБ', '1,43 МБ', '900 байт']);
  expect([600_000, 90_000, 5_000, 250].map(timeText)).toEqual(['10 мин', '1,5 мин', '5 с', '250 мс']);
});

describe('какие числа берёт check', () => {
  test('свежие сохраняются с датой, без ответа берутся они же', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 27, 10) });
    try {
      const dir = folder();
      const fresh = await resolveLimits(dir, async () => ({ values: COMPANY, source: OWN }));
      expect(fresh).toEqual({ values: COMPANY, source: OWN, receivedAt: '2026-12-27T10:00:00.000Z' });
      vi.setSystemTime(Date.UTC(2027, 0, 5));
      expect(await resolveLimits(dir, async () => undefined)).toEqual(fresh);
      expect(await resolveLimits(dir)).toEqual(fresh);
      expect(usedLimitsText(fresh)).toBe('взяты сохранённые 27.12.2026');
    } finally {
      vi.useRealTimers();
    }
  });

  test('пока ответа не было, и при испорченном файле это значения по умолчанию без даты', async () => {
    const dir = folder();
    const defaults = { values: DEFAULT_LIMITS, source: PLATFORM };
    expect(await resolveLimits(dir)).toEqual(defaults);
    mkdirSync(join(dir, '_generated'));
    for (const saved of ['{', '{}', JSON.stringify({ ...COMPANY, source: OWN })]) {
      writeFileSync(join(dir, '_generated', 'limits.json'), saved);
      expect(await resolveLimits(dir, async () => undefined)).toEqual(defaults);
    }
    expect(usedLimitsText(await resolveLimits(dir))).toBe('взяты значения по умолчанию');
  });
});

test('подсказки типов: числа, единицы и откуда они', () => {
  expect(limitHints({ values: DEFAULT_LIMITS, source: PLATFORM })).toMatchInlineSnapshot(`
    "declare module "@pachca/app-sdk/server" {
      interface LimitHints<T> {
        args: {
          /** Вход функции: из этих полей выводятся типы \`args\` обработчика. У задания и вызова из другого приложения до 1 МБ JSON в UTF-8. Лимиты по умолчанию, действующие применяет платформа. */
          args: T;
        };
        returns: {
          /** Итог функции: до 1 МБ JSON в UTF-8. Лимиты по умолчанию, действующие применяет платформа. */
          returns: T;
        };
        handler: {
          /** Обработчик. Вызов длится до 5 с, долгую работу выносят в \`job\`. Лимиты по умолчанию, действующие применяет платформа. */
          handler: T;
        };
        jobHandler: {
          /** Обработчик задания. На весь запуск с шагами, паузами и вложенными заданиями до 10 мин, вложенных вызовов до 100, глубина до 5. Одновременных заданий у приложения до 4. Лимиты по умолчанию, действующие применяет платформа. */
          handler: T;
        };
        delay: {
          /** Не раньше чем через столько миллисекунд, по умолчанию 0. Пауза входит в общий срок задания, до 10 мин. Лимиты по умолчанию, действующие применяет платформа. */
          readonly delay?: number;
        };
        fetch: {
          /** Запрос к хосту из \`fetch\` функции. Тело запроса до 5 МБ, тело ответа до 5 МБ. Лимиты по умолчанию, действующие применяет платформа. */
          readonly fetch: T;
        };
      }
    }
    "
  `);
  const company = limitHints({ values: COMPANY, source: OWN, receivedAt: '2026-12-27T10:00:00.000Z' });
  expect(company).toContain('У задания и вызова из другого приложения до 64 КБ JSON в UTF-8. Лимиты вашего пространства на 27.12.2026, действующие применяет платформа.');
  expect(company).toContain('Тело запроса до 5 МБ, тело ответа до 10 МБ.');
  // Источник свой у каждого числа: общий срок вызова пространство не меняло
  expect(company).toContain('Вызов длится до 5 с, долгую работу выносят в `job`. Лимиты платформы на 27.12.2026');
  expect(company).toContain('Пауза входит в общий срок задания, до 1,5 мин.');
  expect(limitHints({ values: DEFAULT_LIMITS, source: PLATFORM, receivedAt: '2026-12-27T10:00:00.000Z' })).toContain('Лимиты платформы на 27.12.2026');
});
