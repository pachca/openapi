import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bytesText, DEFAULT_LIMITS, LIMIT_FIELDS, timeText, type Limits } from '../limits.js';

/** Чьё это число: общее у платформы или заданное пространству. */
export type LimitSource = 'default' | 'company';

/** Ответ `GET /apps/{id}/limits`. */
export interface LiveLimits {
  values: Limits;
  source: Record<keyof Limits, LimitSource>;
}

/** Лимиты, по которым `check` проверяет код и пишет подсказки. */
export interface KnownLimits extends LiveLimits {
  /** Когда их отдала Пачка, ISO. Нет, пока не отдавала: это значения по умолчанию из SDK. */
  receivedAt?: string;
}

/** Действующие лимиты приложения. `undefined`, когда спросить не у кого или Пачка не ответила. */
export type LoadLimits = () => Promise<LiveLimits | undefined>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Лимиты из ответа Пачки или файла. `undefined`, если это не они. */
export function limitsOf(answer: unknown): LiveLimits | undefined {
  if (!isObject(answer) || !isObject(answer.source)) return undefined;
  const source = answer.source;
  if (!LIMIT_FIELDS.every((f) => Number.isSafeInteger(answer[f]) && (answer[f] as number) > 0 && (source[f] === 'default' || source[f] === 'company'))) return undefined;
  const pick = <T>(from: Record<string, unknown>) => Object.fromEntries(LIMIT_FIELDS.map((f) => [f, from[f]])) as Record<keyof Limits, T>;
  return { values: pick<number>(answer), source: pick<LimitSource>(source) };
}

const DEFAULTS: KnownLimits = { values: DEFAULT_LIMITS, source: Object.fromEntries(LIMIT_FIELDS.map((f) => [f, 'default'])) as KnownLimits['source'] };

const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/**
 * Лимиты для этой проверки: свежие, а если их не получить, последние сохранённые в `_generated/limits.json`. Пока Пачка не
 * отвечала ни разу, это значения по умолчанию. Действующие лимиты платформа применяет сама, какие бы числа здесь ни были.
 */
export async function resolveLimits(dir: string, load?: LoadLimits): Promise<KnownLimits> {
  const file = join(dir, '_generated', 'limits.json');
  const live = await load?.();
  if (live) {
    const known = { ...live, receivedAt: new Date().toISOString() };
    mkdirSync(join(dir, '_generated'), { recursive: true });
    writeFileSync(file, `${JSON.stringify({ receivedAt: known.receivedAt, source: known.source, ...known.values }, null, 2)}\n`);
    return known;
  }
  try {
    const saved: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const known = limitsOf(saved);
    if (known && isObject(saved) && isDate(saved.receivedAt)) return { ...known, receivedAt: saved.receivedAt };
  } catch {
  }
  return DEFAULTS;
}

/** `27.12.2026` по дате UTC. */
const dateText = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

/** Откуда числа этих полей, для подсказок. */
const originText = (known: KnownLimits, fields: readonly (keyof Limits)[]) =>
  known.receivedAt ? `${fields.some((f) => known.source[f] === 'company') ? 'Лимиты вашего пространства' : 'Лимиты платформы'} на ${dateText(known.receivedAt)}` : 'Лимиты по умолчанию';

/** Какие числа взяты, когда свежих нет. */
export const usedLimitsText = (known: KnownLimits): string => (known.receivedAt ? `взяты сохранённые ${dateText(known.receivedAt)}` : 'взяты значения по умолчанию');

/** Подсказки с числами для полей объявления и `ctx`: их дополняет `_generated/server.ts`. */
export function limitHints(known: KnownLimits): string {
  const l = known.values;
  const hint = (fields: readonly (keyof Limits)[], text: string) => `/** ${text} ${originText(known, fields)}, действующие применяет платформа. */`;
  return `declare module "@pachca/app-sdk/server" {
  interface LimitHints<T> {
    args: {
      ${hint(['args_bytes'], `Вход функции: из этих полей выводятся типы \`args\` обработчика. У задания и вызова из другого приложения до ${bytesText(l.args_bytes)} JSON в UTF-8.`)}
      args: T;
    };
    returns: {
      ${hint(['result_bytes'], `Итог функции: до ${bytesText(l.result_bytes)} JSON в UTF-8.`)}
      returns: T;
    };
    handler: {
      ${hint(['call_timeout_ms'], `Обработчик. Вызов длится до ${timeText(l.call_timeout_ms)}, долгую работу выносят в \`job\`.`)}
      handler: T;
    };
    jobHandler: {
      ${hint(['job_timeout_ms', 'job_calls', 'job_depth', 'jobs_per_app'], `Обработчик задания. На весь запуск с шагами, паузами и вложенными заданиями до ${timeText(l.job_timeout_ms)}, вложенных вызовов до ${l.job_calls}, глубина до ${l.job_depth}. Одновременных заданий у приложения до ${l.jobs_per_app}.`)}
      handler: T;
    };
    delay: {
      ${hint(['job_timeout_ms'], `Не раньше чем через столько миллисекунд, по умолчанию 0. Пауза входит в общий срок задания, до ${timeText(l.job_timeout_ms)}.`)}
      readonly delay?: number;
    };
    fetch: {
      ${hint(['fetch_request_bytes', 'fetch_response_bytes'], `Запрос к хосту из \`fetch\` функции. Тело запроса до ${bytesText(l.fetch_request_bytes)}, тело ответа до ${bytesText(l.fetch_response_bytes)}.`)}
      readonly fetch: T;
    };
  }
}
`;
}
